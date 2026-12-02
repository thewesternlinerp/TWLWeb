import { isSnowflake } from './config.mjs';

const positions = [
  ['1566156649159335936','Owner','ownership'],
  ['1566282677709967452','Co-Owner','ownership'],
  ['1575717309044236358','Developer Consultant','developers'],
  ['1566156709280489562','Developer','developers'],
  ['1566156659204563014','Server Management','staff'],
  ['1566156669463822377','Administrator','staff'],
  ['1566156679551389776','Moderator','staff'],
  ['1566266578964578394','Support','staff']
];

export async function listGuildMembers(guildPath, discord) {
    const members = [];
    let after = '0';
    while (true) {
      const page = await discord(`${guildPath}/members?limit=1000&after=${after}`);
      if (!Array.isArray(page)) throw new Error('Discord member list unavailable');
      members.push(...page);
      if (page.length < 1000) break;
      const last = page.at(-1)?.user?.id;
      if (!isSnowflake(last) || BigInt(last) <= BigInt(after)) throw new Error('Discord member pagination failed');
      after = last;
    }
    return members;
}

export function createTeamDirectory(guildPath, discord) {
  let cached;
  let expires = 0;
  let pending;
  async function load() {
    const directory = {ownership:[],staff:[],developers:[]};
    const members = await listGuildMembers(guildPath,discord);
    for (const [role, position, group] of positions) {
      const holders = members.filter(({user,roles,pending}) => !pending && user && !user.bot
        && isSnowflake(user.id) && typeof user.username === 'string' && roles?.includes(role));
      holders.sort((a,b) => a.user.username.localeCompare(b.user.username));
      for (const {user} of holders) {
        if (directory[group].some(entry => entry.id === user.id)) continue;
        const avatar = /^[a-z0-9_]+$/i.test(user.avatar || '')
          ? `https://cdn.discordapp.com/avatars/${user.id}/${user.avatar}.webp?size=128`
          : `https://cdn.discordapp.com/embed/avatars/${(BigInt(user.id) >> 22n) % 6n}.png`;
        directory[group].push({id:user.id,username:user.username,position,avatar});
      }
    }
    cached = directory;
    expires = Date.now() + 60_000;
    return directory;
  }
  return () => {
    if (Date.now() < expires) return cached;
    pending ||= load().finally(() => { pending = undefined; });
    return pending;
  };
}
