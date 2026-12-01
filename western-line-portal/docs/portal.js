import { portalOrigin } from './config.js';

const element = id => document.getElementById(id);
const status = element('portal-status');
const signIn = element('sign-in');
const signOut = element('sign-out');
const sessionLabel = element('session-label');
const roleSearch = element('role-search');
const navigation = [...document.querySelectorAll('[data-view]')];
const departmentBadges = [...document.querySelectorAll('[data-department-role]')];
const supportLink = element('overview-support');
const discordSupportHref = supportLink.getAttribute('href');
let currentView = 'overview';
let memberRoles = [];
let sessionVersion = 0;
let memberId = '';
let fivemRequest;
let managementRoles = [];
let activeRoleDepartment = '';
let activeRoleGroup = '';
const communityViews = new Set(['applications','tickets','announcements']);
const feedRequests = new Map();

function failMessage(code) {
  const descriptions = {
    not_member: 'Join The Western Line on Discord, then try signing in again.',
    denied: 'Discord sign-in was cancelled. You can try again.',
    expired: 'Your Discord sign-in request expired. Please try again.',
    unavailable: 'Discord is temporarily unavailable. Try again in a moment.',
    pending: 'Complete the Discord membership screening, then try again.'
  };
  return descriptions[code] || 'Use your Discord account to sign in.';
}

async function request(path, options) {
  const response = await fetch(path, { cache: 'no-store', ...options });
  const data = await response.json().catch(() => null);
  if (!response.ok || !data) {
    const error = new Error(data?.error || 'The portal could not complete the request. Try again in a moment.');
    error.status = response.status;
    error.code = data?.code;
    throw error;
  }
  return data;
}

function post(path, data = {}) {
  return request(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) });
}

function showView(requested = location.hash.slice(1), moveFocus = false) {
  const selected = navigation.find(link => link.dataset.view === requested && !link.hidden) || navigation[0];
  const previous = currentView;
  currentView = selected.dataset.view;
  for (const link of navigation) {
    element(link.dataset.view).hidden = link !== selected;
    if (link === selected) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }
  element('current-view').textContent = selected.textContent;
  if (communityViews.has(currentView) && previous !== currentView) loadFeed(currentView);
  if (currentView === 'fivem' && previous !== currentView) loadFiveM();
  if (moveFocus && previous !== currentView) {
    element('main').focus();
    window.scrollTo(0, 0);
  }
}

function renderRoles() {
  const query = roleSearch.value.trim().toLocaleLowerCase('en-GB');
  const matches = memberRoles.filter(role => role.name.toLocaleLowerCase('en-GB').includes(query));
  const rows = matches.map(role => {
    const row = document.createElement('li');
    row.textContent = role.name;
    return row;
  });
  element('role-list').replaceChildren(...rows);
  const total = memberRoles.length;
  element('role-count').textContent = query && matches.length !== total
    ? `${matches.length} of ${total} roles`
    : `${total} ${total === 1 ? 'role' : 'roles'}`;
  element('role-search-label').hidden = total === 0;
  element('no-roles').hidden = total !== 0;
  element('no-matching-roles').hidden = total === 0 || matches.length !== 0;
}

function categoryButton({id, name}, select) {
  const button = document.createElement('button');
  button.type = 'button';
  button.value = id;
  button.className = 'dashboard-button dashboard-button-quiet';
  button.textContent = name;
  button.addEventListener('click', select);
  return button;
}

function selectRoleGroup(groupId, preferredRole) {
  activeRoleGroup = groupId;
  for (const button of element('role-divisions').children) {
    button.setAttribute('aria-pressed', String(button.value === groupId));
  }
  const roles = managementRoles.filter(role => role.groupId === groupId);
  const select = element('manageable-roles');
  select.replaceChildren(...roles.map(role => new Option(role.name, role.id)));
  if (roles.some(role => role.id === preferredRole)) select.value = preferredRole;
  element('role-form').hidden = roles.length === 0;
  element('role-group-empty').hidden = !groupId || roles.length > 0;
}

function selectRoleDepartment(department, preferredGroup, preferredRole) {
  activeRoleDepartment = department?.id || '';
  for (const button of element('role-departments').children) {
    button.setAttribute('aria-pressed', String(button.value === activeRoleDepartment));
  }
  const groups = department?.groups || [];
  element('role-divisions').replaceChildren(...groups.map(group =>
    categoryButton(group, () => selectRoleGroup(group.id))
  ));
  const selected = groups.find(group => group.id === preferredGroup) || groups[0];
  selectRoleGroup(selected?.id || '', preferredRole);
}

function renderRoleManagement(departments, roles) {
  managementRoles = roles;
  const department = departments.find(item => item.id === activeRoleDepartment) || departments[0];
  element('role-departments').replaceChildren(...departments.map(item =>
    categoryButton(item, () => {
      if (item.id !== activeRoleDepartment) selectRoleDepartment(item);
    })
  ));
  selectRoleDepartment(department, activeRoleGroup, element('manageable-roles').value);
}

function populate(member) {
  const { user, roles, manageableRoles, roleDepartments, applicationsEnabled, announcementsEnabled, leadership } = member;
  memberId = user.id;
  memberRoles = roles;
  renderRoles();
  const roleIds = new Set(roles.map(role => role.id));
  let joinedDepartments = 0;
  for (const badge of departmentBadges) {
    const joined = roleIds.has(badge.dataset.departmentRole);
    badge.hidden = !joined;
    joinedDepartments += Number(joined);
  }
  element('overview-role-total').textContent = String(roles.length);
  element('overview-department-total').textContent = String(joinedDepartments);
  supportLink.setAttribute('href', applicationsEnabled ? '#tickets' : discordSupportHref);

  element('member-name').textContent = user.displayName;
  element('member-handle').textContent = user.username;
  element('avatar').src = user.avatarUrl || 'media/roundel.png';
  element('welcome-title').textContent = `Welcome, ${user.displayName}`;
  element('welcome-subtitle').textContent = 'Check your roles, explore departments or jump into FiveM.';
  sessionLabel.textContent = user.displayName;

  renderRoleManagement(roleDepartments || [], manageableRoles);
  element('role-management-help').textContent = leadership
    ? 'Add or remove an approved Discord role for a Western Line member.'
    : 'Add or remove a qualification for another member of your division.';
  const available = new Set(['overview', 'profile', 'fivem']);
  if (applicationsEnabled) {
    available.add('applications');
    available.add('tickets');
  }
  if (announcementsEnabled) available.add('announcements');
  if (roleDepartments?.length) available.add('role-management');
  for (const link of navigation) link.hidden = !available.has(link.dataset.view);
  element('guest-sign-in').hidden = true;
  element('overview-account').hidden = false;
  signOut.hidden = false;
  showView();
}

function showSignedOut(message) {
  sessionVersion += 1;
  memberId = '';
  memberRoles = [];
  roleSearch.value = '';
  renderRoles();
  element('member-name').textContent = '';
  element('member-handle').textContent = '';
  element('avatar').src = 'media/roundel.png';
  renderRoleManagement([], []);
  element('fivem-details').hidden = true;
  element('fivem-cad-list').replaceChildren();
  element('fivem-bridge-status').textContent = '';
  element('fivem-status').textContent = '';
  for (const badge of departmentBadges) badge.hidden = true;
  element('overview-role-total').textContent = '';
  element('overview-department-total').textContent = '';
  supportLink.setAttribute('href', discordSupportHref);
  for (const feed of communityViews) {
    element(`${feed}-list`).replaceChildren();
    element(`${feed}-loading`).textContent = '';
  }
  element('welcome-title').textContent = 'The Western Line';
  element('welcome-subtitle').textContent = 'Connect to FiveM, get support and sign in to see your Discord roles.';
  for (const link of navigation) link.hidden = link.dataset.view !== 'overview';
  element('guest-sign-in').hidden = false;
  element('overview-account').hidden = true;
  sessionLabel.textContent = 'Guest';
  signOut.hidden = true;
  status.textContent = message;
  showView();
}

async function initialise() {
  const api = await request('api/status', { signal: AbortSignal.timeout(6000) }).catch(() => null);
  if (!api) {
    if (/^https:\/\/[^/?#]+\/?$/.test(portalOrigin)) {
      signIn.href = new URL('/auth/discord', portalOrigin).href;
    }
    return;
  }
  if (!api.configured) {
    status.textContent = 'Discord sign-in is temporarily unavailable.';
    return;
  }
  signIn.href = 'auth/discord';
  const url = new URL(location.href);
  const auth = url.searchParams.get('auth');
  if (auth) {
    url.searchParams.delete('auth');
    history.replaceState(null, '', url);
  }
  try {
    populate(await request('api/me', { signal: AbortSignal.timeout(24000) }));
  } catch (error) {
    showSignedOut(auth ? failMessage(auth) : error.status === 401 ? failMessage() : error.message);
  }
}

async function handleAction(control, feedback, action) {
  control.disabled = true;
  const idle = 'Working…';
  feedback.textContent = idle;
  try {
    await action();
  } catch (error) {
    if (error.status === 401 || error.code === 'not_member' || error.code === 'pending') {
      showSignedOut(error.message);
    } else {
      feedback.textContent = error.message;
    }
  } finally {
    control.disabled = false;
    if (feedback.textContent === idle) feedback.textContent = '';
  }
}

function textNode(tag, text, className) {
  const node = document.createElement(tag);
  node.textContent = text;
  if (className) node.className = className;
  return node;
}

function displayDate(value) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '' : date.toLocaleDateString('en-GB', {dateStyle:'medium'});
}

function requestRow(record, statuses, feed, feedback) {
  const row = document.createElement('li');
  row.append(textNode('h3', record.subject), textNode('span', record.status, 'request-status'));
  const metadata = [displayDate(record.date), record.requester !== memberId ? `Discord ID ${record.requester}` : '']
    .filter(Boolean).join(' · ');
  if (metadata) row.append(textNode('p', metadata));
  row.append(textNode('p', record.detail, 'request-detail'));
  if (statuses.length) {
    const controls = document.createElement('div');
    controls.className = 'request-controls';
    const select = document.createElement('select');
    select.setAttribute('aria-label', `Status for ${record.subject}`);
    select.replaceChildren(...statuses.map(status => new Option(status, status)));
    select.value = record.status;
    const button = textNode('button', 'Update status', 'dashboard-button dashboard-button-quiet');
    button.type = 'button';
    button.addEventListener('click', () => handleAction(button, feedback, async () => {
      await post(`api/${feed}/review`, {id:record.id,status:select.value});
      await loadFeed(feed);
      if (!feedback.textContent) feedback.textContent = 'Status updated.';
    }));
    controls.append(select,button);
    row.append(controls);
  }
  return row;
}

function announcementRow(post) {
  const row = document.createElement('li');
  const date = displayDate(post.date);
  if (date) row.append(textNode('p', date));
  if (post.text) row.append(textNode('p', post.text, 'request-detail'));
  const link = textNode('a', 'Open in Discord');
  link.href = post.url;
  row.append(link);
  return row;
}

async function loadFeed(feed) {
  const feedback = element(`${feed}-loading`);
  const list = element(`${feed}-list`);
  const ticket = Symbol(feed);
  const version = sessionVersion;
  feedRequests.set(feed,ticket);
  feedback.textContent = 'Loading…';
  try {
    const data = await request(`api/${feed}`);
    if (feedRequests.get(feed) !== ticket || version !== sessionVersion) return;
    const rows = feed === 'announcements' ? data.posts.map(announcementRow)
      : data.records.map(record => requestRow(record,data.statuses,feed,feedback));
    list.replaceChildren(...rows);
    feedback.textContent = rows.length ? '' : 'Nothing to show yet.';
  } catch (error) {
    if (feedRequests.get(feed) !== ticket || version !== sessionVersion) return;
    list.replaceChildren();
    if (error.status === 401 || ['not_member','pending'].includes(error.code)) showSignedOut(error.message);
    else feedback.textContent = error.message;
  }
}

async function loadFiveM() {
  const bridgeStatus = element('fivem-bridge-status');
  const message = element('fivem-status');
  const details = element('fivem-details');
  const button = element('fivem-refresh');
  const version = sessionVersion;
  const ticket = Symbol('FiveM activity');
  fivemRequest = ticket;
  button.disabled = true;
  details.hidden = true;
  bridgeStatus.textContent = 'Checking the FiveM connection…';
  message.textContent = '';
  try {
    const {configured,connected,lastSyncAt,player} = await request('api/fivem', { signal: AbortSignal.timeout(24000) });
    if (fivemRequest !== ticket || version !== sessionVersion) return;
    bridgeStatus.textContent = connected ? 'FiveM connected. Last sync ' + displayDate(lastSyncAt) + '.'
      : lastSyncAt ? 'FiveM has stopped syncing. Last sync ' + displayDate(lastSyncAt) + '.'
      : configured ? 'Waiting for a sync from the FiveM server.' : 'The FiveM bridge needs to be configured.';
    if (!player) {
      if (connected) message.textContent = 'Join FiveM with this Discord account to sync your activity.';
      return;
    }
    message.textContent = player.online ? 'Online in FiveM' : 'Last seen ' + displayDate(player.observedAt);
    const character = {saved:'Saved appearance linked',none:'No saved appearance',unavailable:'Character resource unavailable'};
    element('fivem-character').textContent = character[player.character];
    const minutes = Math.floor(player.playSeconds/60);
    element('fivem-time').textContent = `${Math.floor(minutes/60)}h ${minutes%60}m`;
    element('fivem-since').textContent = 'Tracked since ' + displayDate(player.trackedSince);
    element('fivem-cad-status').textContent = player.cadAvailable
      ? player.incidents.length ? '' : 'No incidents assigned to your unit.'
      : 'Assignments are available when connected and on an eligible shift.';
    element('fivem-cad-list').replaceChildren(...player.incidents.map(incident => {
      const row = document.createElement('li');
      row.append(textNode('h3',`Incident #${incident.id}`),textNode('span',incident.status,'request-status'),textNode('p',incident.priority));
      return row;
    }));
    details.hidden = false;
  } catch (error) {
    if (fivemRequest === ticket && version === sessionVersion) bridgeStatus.textContent = error.message;
  } finally {
    if (fivemRequest === ticket) button.disabled = false;
  }
}

window.addEventListener('hashchange', () => {
  if (location.hash !== '#main') showView(location.hash.slice(1), true);
});
roleSearch.addEventListener('input', renderRoles);
element('fivem-refresh').addEventListener('click', loadFiveM);
element('sync').addEventListener('click', event => {
  handleAction(event.currentTarget, element('sync-feedback'), async () => {
    const version = sessionVersion;
    const member = await request('api/me', { signal: AbortSignal.timeout(24000) });
    if (version !== sessionVersion) return;
    populate(member);
    element('sync-feedback').textContent = 'Roles refreshed.';
  });
});
signOut.addEventListener('click', async () => {
  signOut.disabled = true;
  sessionVersion += 1;
  try {
    await post('api/logout');
    element('application-form').reset();
    element('role-form').reset();
    element('ticket-form').reset();
    for (const id of ['sync-feedback','application-feedback','role-feedback','ticket-feedback']) element(id).textContent = '';
    showSignedOut('You’ve signed out.');
    signIn.focus();
  } catch {
    sessionLabel.textContent = 'Sign-out failed. Try again.';
  } finally {
    signOut.disabled = false;
  }
});
for (const [formId,feedbackId,feed] of [
  ['application-form','application-feedback','applications'], ['ticket-form','ticket-feedback','tickets']
]) {
  element(formId).addEventListener('submit', event => {
    event.preventDefault();
    const form = event.currentTarget;
    const data = Object.fromEntries(new FormData(form));
    const feedback = element(feedbackId);
    handleAction(event.submitter, feedback, async () => {
      const result = await post(`api/${feed}`,data);
      form.reset();
      feedback.textContent = result.message;
      await loadFeed(feed);
    });
  });
}
element('role-form').addEventListener('submit', event => {
  event.preventDefault();
  const data = Object.fromEntries(new FormData(event.currentTarget));
  const feedback = element('role-feedback');
  handleAction(event.submitter, feedback, async () => {
    const result = await post('api/roles', data);
    feedback.textContent = result.message;
  });
});

initialise();
