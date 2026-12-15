import { portalOrigin } from './config.js';

const element = id => document.getElementById(id);
const status = element('portal-status');
const signIn = element('sign-in');
const signOut = element('sign-out');
const sessionLabel = element('session-label');
const roleSearch = element('role-search');
const menuToggle = element('portal-menu-toggle');
const portalMenu = element('portal-menu');
const navigation = [...document.querySelectorAll('[data-view]')];
const departmentBadges = [...document.querySelectorAll('[data-department-role]')];
const supportLink = element('overview-support');
const discordSupportHref = supportLink.getAttribute('href');
let currentView = 'overview';
let memberRoles = [];
let sessionVersion = 0;
let memberId = '';
let fivemRequest;
let fleetRequest;
let fleetRows = [];
let managementRoles = [];
let activeRoleDepartment = '';
let activeRoleGroup = '';
let applicationOptionsRequest;
let preferredHub = '';
let leadDashboardRequest;
let recruitRequest;
const emptyFeeds = {
  training: 'No training requests or sign-offs yet.',
  applications: 'No recent applications.',
  tickets: 'No recent support tickets.',
  announcements: 'No announcements have been posted yet.'
};
const communityViews = new Set(Object.keys(emptyFeeds));
const feedRequests = new Map();

function failMessage(code) {
  const descriptions = {
    not_member: 'Join The Western Line on Discord, then try signing in again.',
    denied: 'Discord sign-in was cancelled. You can try again.',
    expired: 'Your Discord sign-in request expired. Please try again.',
    unavailable: 'Discord is temporarily unavailable. Try again in a moment.',
    pending: 'Complete the Discord membership screening, then try again.'
  };
  return descriptions[code] || 'Use the account you use in The Western Line Discord server.';
}

async function request(path, options) {
  let response;
  try {
    response = await fetch(path, { cache: 'no-store', ...options });
  } catch (error) {
    if (error.name === 'TimeoutError') throw new Error('The portal took too long to respond. Try again.');
    if (error instanceof TypeError) throw new Error('Could not reach the portal. Check your connection and try again.');
    throw error;
  }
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

function setMenuOpen(open) {
  menuToggle.setAttribute('aria-expanded', String(open));
  if (open) portalMenu.removeAttribute('data-collapsed');
  else portalMenu.setAttribute('data-collapsed', '');
}

function setViewAccess(available) {
  for (const link of navigation) link.hidden = !available.has(link.dataset.view);
  for (const view of ['profile','fivem','applications','role-management','my-division']) {
    element(`overview-${view}`).hidden = !available.has(view);
  }
  element('overview-discord').hidden = available.has('profile');
}

function showView(requested = location.hash.slice(1), moveFocus = false) {
  const hub = requested.match(/^hub-(met|las|lfb|highways|civilian|btp|rnli)(?:\/[a-z0-9-]+)?$/)?.[1];
  if (hub) preferredHub = hub;
  if (hub) requested = 'department-hubs';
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
  if (currentView === 'applications' && previous !== currentView) loadApplicationOptions();
  if (currentView === 'department-hubs' && (previous !== currentView || hub)) loadHubs();
  if (currentView === 'my-division' && previous !== currentView) loadRecruitProgress();
  if (currentView === 'division-lead' && previous !== currentView) loadLeadDashboard();
  if (currentView === 'overview' && previous !== currentView && memberId) loadCalendar();
  if (currentView === 'fivem' && previous !== currentView) {
    loadFiveM();
    loadFleet();
  }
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
  const placeholder = new Option('Choose a role', '', true, true);
  placeholder.disabled = true;
  select.replaceChildren(placeholder, ...roles.map(role => new Option(role.name, role.id)));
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
  const available = new Set(['overview', 'profile', 'fivem', 'department-hubs','my-division']);
  if (applicationsEnabled) {
    available.add('applications');
    available.add('tickets');
    available.add('training');
  }
  if (announcementsEnabled) available.add('announcements');
  if (roleDepartments?.length) available.add('role-management');
  if (member.development?.leadScopes.length && applicationsEnabled) available.add('division-lead');
  setViewAccess(available);
  renderDevelopment(member.development, applicationsEnabled);
  element('guest-sign-in').hidden = true;
  element('overview-calendar').hidden = false;
  element('overview-account').hidden = false;
  element('training-qualifications').textContent = member.qualifications?.map(role=>role.name).join(' · ') || 'No tracked qualification roles yet.';
  signOut.hidden = false;
  showView();
  if (currentView === 'overview') loadCalendar();
}

function showSignedOut(message, reason) {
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
  element('fivem-fleet-freshness').textContent = '';
  element('fivem-status').textContent = '';
  fleetRows = [];
  element('fleet-search').value = '';
  element('fleet-search-label').hidden = true;
  element('fleet-rows').replaceChildren();
  element('fleet-status').textContent = '';
  element('overview-calendar').hidden = true;
  element('calendar-events').replaceChildren();
  element('hub-content').hidden = true;
  element('hub-select').replaceChildren();
  preferredHub = '';
  element('my-division-links').replaceChildren();
  element('division-training-progress').replaceChildren();
  element('division-lead-scope').textContent = '';
  for (const key of ['requests','applications','events']) {
    element('lead-' + key).replaceChildren();
    element('lead-' + key + '-status').textContent = '';
  }
  element('training-qualifications').textContent = '';
  element('application-options').replaceChildren();
  element('application-options-status').textContent = '';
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
  setViewAccess(new Set(['overview']));
  element('guest-sign-in').hidden = false;
  element('overview-account').hidden = true;
  sessionLabel.textContent = 'Guest';
  signOut.hidden = true;
  status.textContent = message;
  const joinLink = element('sign-in-join');
  joinLink.hidden = !['not_member','pending'].includes(reason);
  joinLink.textContent = reason === 'pending' ? 'Open Discord to finish joining' : 'Join The Western Line Discord';
  showView();
}

async function initialise() {
  const api = await request('api/status', { signal: AbortSignal.timeout(6000) }).catch(() => null);
  if (!api) {
    if (/^https:\/\/[^/?#]+\/?$/.test(portalOrigin)) {
      signIn.href = new URL('/auth/discord', portalOrigin).href;
      updateSignInDestination();
    }
    return;
  }
  if (!api.configured) {
    status.textContent = 'Discord sign-in is temporarily unavailable.';
    signIn.hidden = true;
    return;
  }
  signIn.href = 'auth/discord';
  updateSignInDestination();
  const url = new URL(location.href);
  const auth = url.searchParams.get('auth');
  if (auth) {
    url.searchParams.delete('auth');
    history.replaceState(null, '', url);
  }
  try {
    populate(await request('api/me', { signal: AbortSignal.timeout(24000) }));
  } catch (error) {
    showSignedOut(auth ? failMessage(auth) : error.status === 401 ? failMessage() : error.message, auth || error.code);
  }
}

function updateSignInDestination() {
  const url = new URL(signIn.href,location.href);
  if (location.hash === '#applications') url.searchParams.set('view','applications');
  else url.searchParams.delete('view');
  signIn.href = url.href;
}

async function handleAction(control, feedback, action) {
  control.disabled = true;
  const idle = 'Working…';
  feedback.textContent = idle;
  try {
    await action();
  } catch (error) {
    if (error.status === 401 || error.code === 'not_member' || error.code === 'pending') {
      showSignedOut(error.message, error.code);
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

function displayDate(value, includeTime = false) {
  const date = new Date(value);
  const format = includeTime ? {dateStyle:'medium',timeStyle:'short'} : {dateStyle:'medium'};
  return Number.isNaN(date.getTime()) ? '' : date.toLocaleString('en-GB', format);
}

function requestRow(record, statuses, feed, feedback) {
  const row = document.createElement('li');
  row.append(textNode('h3', record.subject), textNode('span', record.status, 'request-status'));
  const metadata = [displayDate(record.date), record.requester !== memberId ? `Discord ID ${record.requester}` : '']
    .filter(Boolean).join(' · ');
  if (metadata) row.append(textNode('p', metadata));
  row.append(textNode('p', record.detail, 'request-detail'));
  if (record.signOff) row.append(textNode('p', 'Signed off ' + record.signOff));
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

function applicationOption(option, canEditLinks) {
  const row = document.createElement('div');
  const item = textNode(option.open ? 'a' : 'button', '',
    'application-department department-' + option.department.replace('civilian','civ'));
  const code = {highways:'NH', civilian:'CIV'}[option.department] || option.department.toUpperCase();
  const badge = textNode('span', option.department === 'civilian' ? '👤' : code, 'application-department-badge');
  badge.setAttribute('aria-hidden', 'true');
  const logo = {
    met:'department-met.png', las:'department-las.png', lfb:'department-lfb.png',
    highways:'department-highways.png', rnli:'department-rnli.png', btp:'department-btp.png'
  }[option.department];
  if (logo) {
    const icon = document.createElement('img');
    icon.alt = '';
    icon.addEventListener('load', () => badge.replaceChildren(icon), {once:true});
    icon.src = 'media/' + logo;
  }
  const details = document.createElement('span');
  details.append(
    textNode('small', option.open ? 'Applications open' : 'Applications closed'),
    textNode('strong', option.name)
  );
  if (option.open) details.append(textNode('span', 'Open application form →'));
  item.append(badge, details);
  if (option.open) item.href = option.url;
  else {
    item.type = 'button';
    item.disabled = true;
  }
  row.append(item);
  if (!option.canManage) return row;
  const feedback = textNode('p','','dashboard-feedback');
  feedback.setAttribute('role','status');
  const controls = document.createElement('div');
  controls.className = 'request-controls';
  const toggle = textNode('button',option.open ? 'Close applications' : 'Open applications','dashboard-button dashboard-button-quiet');
  toggle.type = 'button';
  toggle.setAttribute('aria-label',toggle.textContent + ' for ' + option.name);
  toggle.disabled = !option.hasLink;
  async function save(data) {
    await post('api/application-options',{id:option.id,...data});
    await loadApplicationOptions();
  }
  toggle.addEventListener('click',() => handleAction(toggle,feedback,() => save({open:!option.open})));
  controls.append(toggle);
  row.append(controls);
  if (canEditLinks) {
    const form = document.createElement('form');
    const label = textNode('label','Application link for ' + option.name);
    const url = document.createElement('input');
    url.type = 'url';
    url.required = true;
    url.maxLength = 1200;
    url.placeholder = 'https://';
    label.append(url);
    const saveLink = textNode('button','Save link','dashboard-button dashboard-button-quiet');
    saveLink.type = 'submit';
    form.append(label,saveLink);
    form.addEventListener('submit',event => {
      event.preventDefault();
      handleAction(saveLink,feedback,() => save({open:option.open,url:url.value.trim()}));
    });
    const details = document.createElement('details');
    details.append(textNode('summary',option.hasLink ? 'Replace application link' : 'Add application link'),form);
    row.append(details);
  }
  row.append(feedback);
  return row;
}

async function loadApplicationOptions() {
  const optionsPanel = element('application-options');
  const status = element('application-options-status');
  const version = sessionVersion;
  const ticket = Symbol('application options');
  applicationOptionsRequest = ticket;
  optionsPanel.replaceChildren();
  status.textContent = 'Checking application availability…';
  try {
    const {options,canEditLinks} = await request('api/application-options',{signal:AbortSignal.timeout(24000)});
    if (version !== sessionVersion || applicationOptionsRequest !== ticket) return;
    optionsPanel.replaceChildren(...options.filter(option => option.id === option.department || option.hasLink || option.canManage)
      .map(option => applicationOption(option,canEditLinks)));
    status.textContent = '';
  } catch (error) {
    if (version === sessionVersion && applicationOptionsRequest === ticket) status.textContent = error.message;
  }
}

async function loadFeed(feed) {
  const feedback = element(`${feed}-loading`);
  const list = element(`${feed}-list`);
  const button = element(`${feed}-refresh`);
  const ticket = Symbol(feed);
  const version = sessionVersion;
  feedRequests.set(feed,ticket);
  button.disabled = true;
  feedback.textContent = 'Loading…';
  try {
    const data = await request(`api/${feed}`, {signal:AbortSignal.timeout(24000)});
    if (feedRequests.get(feed) !== ticket || version !== sessionVersion) return;
    const rows = feed === 'announcements' ? data.posts.map(announcementRow)
      : data.records.map(record => requestRow(record,record.reviewStatuses || data.statuses,feed,feedback));
    if (feed === 'training') {
      const select = element('training-division');
      const selected = select.value;
      select.replaceChildren(new Option('Choose a division',''),...data.divisions.map(item=>new Option(item.name,item.id)));
      if (data.divisions.some(item=>item.id===selected)) select.value = selected;
    }
    list.replaceChildren(...rows);
    feedback.textContent = rows.length ? '' : emptyFeeds[feed];
  } catch (error) {
    if (feedRequests.get(feed) !== ticket || version !== sessionVersion) return;
    list.replaceChildren();
    if (error.status === 401 || ['not_member','pending'].includes(error.code)) showSignedOut(error.message, error.code);
    else feedback.textContent = error.message;
  } finally {
    if (feedRequests.get(feed) === ticket) button.disabled = false;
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
  element('fivem-fleet-freshness').textContent = '';
  message.textContent = '';
  try {
    const {configured,connected,lastSyncAt,player,fleetCheckedAt,fleetCurrent} = await request('api/fivem', { signal: AbortSignal.timeout(24000) });
    if (fivemRequest !== ticket || version !== sessionVersion) return;
    bridgeStatus.textContent = connected ? 'FiveM connected. Last sync ' + displayDate(lastSyncAt, true) + '.'
      : lastSyncAt ? 'No recent FiveM sync. Last update ' + displayDate(lastSyncAt, true) + '.'
      : configured ? 'Waiting for a sync from the FiveM server.' : 'The FiveM bridge needs to be configured.';
    element('fivem-fleet-freshness').textContent = fleetSyncLabel(fleetCheckedAt,fleetCurrent);
    if (!player) {
      if (connected) message.textContent = 'Join FiveM with this Discord account to sync your activity.';
      return;
    }
    message.textContent = player.online ? 'Online in FiveM' : 'Last seen ' + displayDate(player.observedAt, true);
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
    if (fivemRequest !== ticket || version !== sessionVersion) return;
    if (error.status === 401 || ['not_member','pending'].includes(error.code)) showSignedOut(error.message, error.code);
    else bridgeStatus.textContent = error.message;
  } finally {
    if (fivemRequest === ticket) button.disabled = false;
  }
}

function renderFleet() {
  const query = element('fleet-search').value.trim().toLowerCase();
  const matches = fleetRows.filter(row => (row.name + ' ' + row.category).toLowerCase().includes(query));
  const rows = matches.slice(0,40).map(vehicle => {
    const row = document.createElement('li');
    row.append(textNode('h3',vehicle.name),textNode('span',vehicle.allowed ? 'Eligible' : 'Locked','request-status'));
    row.append(textNode('p',vehicle.category + (vehicle.reason ? ' · ' + vehicle.reason : '')));
    return row;
  });
  if (!matches.length) rows.push(textNode('li','No matching vehicles.'));
  if (matches.length > 40) rows.push(textNode('li','Showing 40 of ' + matches.length + ' vehicles. Search to narrow the list.'));
  element('fleet-rows').replaceChildren(...rows);
}

async function loadCalendar() {
  const version = sessionVersion;
  const status = element('calendar-status');
  const list = element('calendar-events');
  status.textContent = 'Checking Discord events…';
  const next = element('next-patrol');
  const sync = element('patrol-fleet-sync');
  next.textContent = 'Checking the patrol schedule…';
  sync.textContent = 'Checking your fleet sync…';
  request('api/fivem',{signal:AbortSignal.timeout(24000)}).then(({fleetCheckedAt,fleetCurrent})=>{
    if (version === sessionVersion) sync.textContent = fleetSyncLabel(fleetCheckedAt,fleetCurrent);
  }).catch(()=>{
    if (version === sessionVersion) sync.textContent = 'Fleet sync status is unavailable.';
  });
  try {
    const {events,nextPatrol:patrol} = await request('api/calendar', {signal:AbortSignal.timeout(24000)});
    if (version !== sessionVersion) return;
    next.textContent = patrol ? 'Next patrol · ' + patrol.name + ' · ' + (patrol.active ? 'Live now' : displayDate(patrol.startsAt,true)) : 'No patrol currently scheduled in Discord.';
    list.replaceChildren(...events.map(event => {
      const row = document.createElement('li');
      const link = textNode('a', 'RSVP in Discord');
      link.href = event.url;
      row.append(textNode('h3',event.name),textNode('p',event.active ? 'Live now' : displayDate(event.startsAt,true)),link);
      return row;
    }));
    status.textContent = events.length ? '' : 'No upcoming Discord events.';
  } catch (error) {
    if (version === sessionVersion) {
      status.textContent = error.message;
      next.textContent = 'Could not check the patrol schedule.';
    }
  }
}

function fleetSyncLabel(last,current) {
  if (current) return 'Fleet access is current. Last synced ' + displayDate(last,true) + '.';
  if (last) return 'Fleet access needs a fresh sync. Last received ' + displayDate(last,true) + '.';
  return 'No recent fleet data for this account. Join FiveM to sync your access.';
}

function renderDevelopment(development, trainingAvailable) {
  const {memberships=[],trainingPlan=[],leadScopes=[]} = development || {};
  element('my-division-links').replaceChildren(...memberships.map(item=>{
    const row = document.createElement('li');
    const link = textNode('a',item.name);
    link.href = '#hub-' + item.department + (item.id === item.department ? '' : '/' + item.id);
    row.append(link);
    return row;
  }));
  if (!preferredHub) preferredHub = memberships[0]?.department || '';
  element('my-division-empty').textContent = memberships.length ? '' : 'No matching division role yet. Browse Department Hubs to see your options.';
  element('recruit-membership').textContent = memberships.length ? 'Department or division role verified.' : 'No department role verified yet.';
  for (const id of ['recruit-applications','recruit-training','division-training-request']) {
    element(id).href = trainingAvailable ? (id === 'recruit-applications' ? '#applications' : '#training') : discordSupportHref;
  }
  const plans = trainingPlan.filter(plan=>plan.qualifications.length).map(plan=>{
    const group = document.createElement('section');
    const held = plan.qualifications.filter(item=>item.held).length;
    group.append(textNode('h3',plan.name),textNode('p',held + ' of ' + plan.qualifications.length + ' tracked qualifications held'));
    const list = document.createElement('ul');
    list.className = 'request-list';
    for (const qualification of plan.qualifications) {
      const row = document.createElement('li');
      row.append(document.createTextNode(qualification.name + ' '),
        textNode('span',qualification.held ? 'Held' : 'Available to train','request-status'));
      list.append(row);
    }
    group.append(list);
    return group;
  });
  element('division-training-progress').replaceChildren(...(plans.length ? plans : [textNode('p','No tracked qualification plan for your current division roles.')]));
  const primary = leadScopes.filter(scope=>scope.id===scope.department);
  element('division-lead-scope').textContent = primary.length
    ? primary.map(scope=>scope.name).join(' · ') : leadScopes.map(scope=>scope.name).join(' · ');
}

async function loadRecruitProgress() {
  const version = sessionVersion;
  const ticket = Symbol('recruit');
  recruitRequest = ticket;
  const induction = element('recruit-induction');
  const activity = element('recruit-fivem');
  induction.textContent = 'Checking training records…';
  activity.textContent = 'Checking FiveM activity…';
  const results = await Promise.allSettled([
    request('api/training',{signal:AbortSignal.timeout(24000)}),request('api/fivem',{signal:AbortSignal.timeout(24000)})
  ]);
  if (version !== sessionVersion || recruitRequest !== ticket) return;
  const [training,fivem] = results;
  if (training.status === 'fulfilled') {
    const records = training.value.records.filter(record=>record.requester === memberId);
    induction.textContent = records.some(record=>record.signOff) ? 'A training sign-off is recorded. Check your induction with your division.'
      : records.some(record=>['Requested','Scheduled'].includes(record.status)) ? 'Training request in progress.' : 'No training request recorded yet.';
  } else induction.textContent = 'Training records are unavailable.';
  activity.textContent = fivem.status !== 'fulfilled' ? 'FiveM activity is unavailable.' : fivem.value.player
    ? 'Linked FiveM activity detected.' : 'No recent linked FiveM activity.';
}

async function loadLeadDashboard() {
  const version = sessionVersion;
  const ticket = Symbol('lead-dashboard');
  leadDashboardRequest = ticket;
  const button = element('division-lead-refresh');
  button.disabled = true;
  const feeds = {requests:'No pending training requests.',applications:'No applications open in your scope.',events:'No upcoming Discord sessions tagged for your scope.'};
  for (const key of Object.keys(feeds)) element('lead-' + key + '-status').textContent = 'Loading…';
  try {
    const data = await request('api/lead-dashboard',{signal:AbortSignal.timeout(24000)});
    if (version !== sessionVersion || leadDashboardRequest !== ticket) return;
    for (const [key,empty] of Object.entries(feeds)) {
      const entries = data[key];
      element('lead-' + key + '-status').textContent = entries ? (entries.length ? '' : empty) : 'Could not load this list.';
      element('lead-' + key).replaceChildren(...(entries || []).map(item=>{
        const row = document.createElement('li');
        const link = textNode('a',item.subject || item.name);
        link.href = key === 'events' ? item.url : key === 'applications' ? '#applications' : '#training';
        row.append(link);
        if (item.startsAt || item.status) row.append(textNode('p',item.startsAt ? displayDate(item.startsAt,true) : item.status));
        return row;
      }));
    }
  } catch (error) {
    if (version === sessionVersion && leadDashboardRequest === ticket) {
      for (const key of Object.keys(feeds)) {
        element('lead-' + key).replaceChildren();
        element('lead-' + key + '-status').textContent = error.message;
      }
    }
  } finally {
    if (leadDashboardRequest === ticket) button.disabled = false;
  }
}

let hubs = [];
function renderHub() {
  const hub = hubs.find(item=>item.id===element('hub-select').value);
  const panel = element('hub-content');
  panel.hidden = !hub;
  if (!hub) return;
  element('hub-name').textContent = hub.name;
  element('hub-photo').hidden = !hub.image;
  if (hub.image) element('hub-image').src = 'media/' + hub.image;
  else element('hub-image').removeAttribute('src');
  element('hub-station').textContent = hub.station || '';
  element('hub-divisions').textContent = hub.divisions.length ? hub.divisions.join(' · ') : '';
  const command = element('hub-command');
  command.replaceChildren();
  if (hub.command) {
    function roster(title, people, id) {
      const group = document.createElement('section');
      group.className = 'dashboard-panel';
      if (id) group.id = 'hub-command-' + id;
      group.append(textNode('h3',title));
      const list = document.createElement('ul');
      list.className = 'request-list';
      for (const person of people) {
        const row = document.createElement('li');
        const link = textNode('a',person.username);
        link.href = 'https://discord.com/users/' + person.id;
        row.append(link,textNode('p',person.rank));
        list.append(row);
      }
      group.append(list);
      if (!people.length) group.append(textNode('p','No verified command contacts.'));
      return group;
    }
    if (hub.command.divisions.length || hub.command.leads.length) {
      command.append(roster('Service command',hub.command.leads),...hub.command.divisions
        .map(division=>roster(division.name + ' command',division.contacts,division.id)));
    }
  }
  element('hub-links').replaceChildren(...hub.links.map(resource=>{
    const row = document.createElement('li');
    const link = textNode('a',resource.label);
    link.href = resource.url;
    row.append(link);
    return row;
  }));
  element('hub-resource-note').textContent = hub.links.length ? '' : 'No department resources are available to your Discord account here yet.';
  element('hub-training').hidden = !hub.training || navigation.find(link=>link.dataset.view==='training').hidden;
  const target = location.hash.match(/^#hub-[a-z]+\/([a-z0-9-]+)$/)?.[1];
  if (target) element('hub-command-' + target)?.scrollIntoView({block:'start'});
}

async function loadHubs() {
  const version = sessionVersion;
  const status = element('hub-status');
  const select = element('hub-select');
  status.textContent = 'Loading department resources…';
  element('hub-content').hidden = true;
  try {
    const result = await request('api/department-hubs',{signal:AbortSignal.timeout(24000)});
    if (version !== sessionVersion) return;
    const previous = preferredHub || select.value;
    hubs = result.hubs;
    select.replaceChildren(...hubs.map(hub=>new Option(hub.name,hub.id)));
    if (hubs.some(hub=>hub.id===previous)) select.value = previous;
    status.textContent = '';
    renderHub();
  } catch (error) {
    if (version === sessionVersion) status.textContent = error.message;
  }
}

async function loadFleet() {
  const button = element('fleet-refresh');
  const feedback = element('fleet-status');
  const version = sessionVersion;
  const ticket = Symbol('fleet');
  fleetRequest = ticket;
  button.disabled = true;
  feedback.textContent = 'Checking the in-game garage…';
  fleetRows = [];
  element('fleet-rows').replaceChildren();
  element('fleet-search-label').hidden = true;
  try {
    const {online,snapshot} = await request('api/fivem/fleet', {signal:AbortSignal.timeout(24000)});
    if (fleetRequest !== ticket || version !== sessionVersion) return;
    if (!snapshot) {
      feedback.textContent = online ? 'Waiting for the in-game garage to send your fleet access.'
        : 'Join FiveM with this Discord account, then refresh after the next sync.';
      return;
    }
    fleetRows = snapshot.rows;
    feedback.textContent = 'Updated ' + displayDate(snapshot.observedAt,true)
      + '. Bay and vehicle availability are checked in-game.' + (snapshot.limited ? ' Only part of the fleet was received.' : '');
    element('fleet-search-label').hidden = false;
    renderFleet();
  } catch (error) {
    if (fleetRequest === ticket && version === sessionVersion) feedback.textContent = error.message;
  } finally {
    if (fleetRequest === ticket) button.disabled = false;
  }
}

menuToggle.hidden = false;
setMenuOpen(false);
menuToggle.addEventListener('click', () => setMenuOpen(menuToggle.getAttribute('aria-expanded') !== 'true'));
element('portal-sidebar').addEventListener('keydown', event => {
  if (event.key !== 'Escape' || menuToggle.getAttribute('aria-expanded') !== 'true') return;
  setMenuOpen(false);
  menuToggle.focus();
});
for (const link of navigation) {
  link.addEventListener('click', () => {
    if (menuToggle.getAttribute('aria-expanded') !== 'true') return;
    setMenuOpen(false);
    if (link.dataset.view === currentView) element('main').focus({preventScroll:true});
  });
}
window.addEventListener('hashchange', () => {
  updateSignInDestination();
  setMenuOpen(false);
  if (location.hash !== '#main') showView(location.hash.slice(1), true);
});
roleSearch.addEventListener('input', renderRoles);
for (const feed of communityViews) {
  element(`${feed}-refresh`).addEventListener('click', () => {
    loadFeed(feed);
    if (feed === 'applications') loadApplicationOptions();
  });
}
element('fivem-refresh').addEventListener('click', loadFiveM);
element('fleet-refresh').addEventListener('click', loadFleet);
element('fleet-search').addEventListener('input', renderFleet);
element('hub-select').addEventListener('change',event=>{
  preferredHub = event.currentTarget.value;
  renderHub();
});
element('division-lead-refresh').addEventListener('click',loadLeadDashboard);
element('training-form').addEventListener('submit',event=>{
  event.preventDefault();
  const form = event.currentTarget;
  const feedback = element('training-feedback');
  const data = Object.fromEntries(new FormData(form));
  handleAction(event.submitter || form.querySelector('button[type="submit"]'),feedback,async()=>{
    const result = await post('api/training',data);
    form.reset();
    feedback.textContent = result.message;
    await loadFeed('training');
  });
});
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
    element('role-form').reset();
    element('ticket-form').reset();
    element('training-form').reset();
    for (const id of ['sync-feedback','role-feedback','ticket-feedback','training-feedback']) element(id).textContent = '';
    showSignedOut('You’ve signed out.');
    signIn.focus();
  } catch {
    sessionLabel.textContent = 'Sign-out failed. Try again.';
  } finally {
    signOut.disabled = false;
  }
});
element('ticket-form').addEventListener('submit', event => {
  event.preventDefault();
  const form = event.currentTarget;
  const data = Object.fromEntries(new FormData(form));
  const feedback = element('ticket-feedback');
  handleAction(event.submitter || form.querySelector('button[type="submit"]'), feedback, async () => {
    const result = await post('api/tickets',data);
    form.reset();
    feedback.textContent = result.message;
    await loadFeed('tickets');
  });
});
const roleMember = element('role-member');
roleMember.addEventListener('paste', event => {
  const text = event.clipboardData?.getData('text/plain').trim() || '';
  const id = text.match(/^(?:<@!?([0-9]{17,20})>|https:\/\/(?:www\.)?discord\.com\/users\/([0-9]{17,20})\/?|([0-9]{17,20}))$/i);
  if (!id) return;
  event.preventDefault();
  roleMember.value = id[1] || id[2] || id[3];
});
element('role-form').addEventListener('submit', event => {
  event.preventDefault();
  const form = event.currentTarget;
  const data = Object.fromEntries(new FormData(form));
  const feedback = element('role-feedback');
  handleAction(event.submitter || form.querySelector('button[type="submit"]'), feedback, async () => {
    const result = await post('api/roles', data);
    feedback.textContent = result.message;
  });
});

initialise();
