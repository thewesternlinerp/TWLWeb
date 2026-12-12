import { portalOrigin } from './config.js';

function node(tag, value, className) {
  const element = document.createElement(tag);
  element.textContent = value;
  if (className) element.className = className;
  return element;
}

function teamCard(member) {
  const card = node('a', '', 'team-card');
  card.href = 'https://discord.com/users/' + member.id;
  const avatar = node('img', '', 'initials team-avatar');
  avatar.src = member.avatar;
  avatar.alt = '';
  avatar.loading = 'lazy';
  avatar.width = avatar.height = 48;
  avatar.addEventListener('error', () => { avatar.src = 'media/roundel.png'; }, {once:true});
  const details = node('div', '', 'team-card-details');
  details.append(node('small',member.position),node('h3',member.username),node('p','Discord ID ' + member.id));
  card.append(avatar,details);
  return card;
}

async function renderTeam() {
  const sections = document.querySelectorAll('[data-team]');
  try {
    const response = await fetch(new URL('/api/team',portalOrigin), {signal:AbortSignal.timeout(45_000)});
    if (!response.ok) throw new Error('Team directory unavailable');
    const directory = await response.json();
    for (const section of sections) {
      const members = directory[section.dataset.team] || [];
      section.replaceChildren(...members.map(teamCard));
      if (!members.length) section.textContent = 'No current role holders.';
    }
  } catch {
    for (const section of sections) section.textContent = 'Could not load the Discord team. Refresh to try again.';
  }
}

const theme = document.querySelector('[data-theme-select]');
if (theme) {
  let saved;
  try { saved = localStorage.getItem('twl-site-theme'); } catch { /* Storage may be disabled. */ }
  const fallback = window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  theme.value = ['light','dark','gradient'].includes(saved) ? saved : fallback;
  document.documentElement.dataset.theme = theme.value;
  theme.hidden = false;
  theme.addEventListener('change', () => {
    document.documentElement.dataset.theme = theme.value;
    try { localStorage.setItem('twl-site-theme', theme.value); } catch { /* Apply for this page only. */ }
  });
}
renderTeam();
