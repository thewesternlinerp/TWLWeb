import { guildId, isSnowflake, leaders } from './config.mjs';
import { applicationTargets, canManageApplication, canReviewTraining, departmentCommand, leadershipRoles, memberDevelopment, trainingDivisions } from './qualifications.mjs';
import { listGuildMembers } from './team.mjs';

const guildPath = `/guilds/${guildId}`;
const viewChannel = 1n << 10n;
const readHistory = 1n << 16n;
const administrator = 1n << 3n;
const formerPortalBot = '1566252502419247164';
const managementRole = '1566156659204563014';
const reviewManagementRoles = new Set([managementRole, '1581379503849218130', '1581077142173782056']);

const departments = new Map([
  ['MET', 'Metropolitan Police Service'], ['LAS', 'London Ambulance Service'], ['LFB', 'London Fire Brigade']
]);
const hubResources = {
  met:{station:'Lewisham Police Station',image:'lewisham-police-station.jpg',channels:[
    ['MET information hub','1566163269016752138'],['MET training calendar','1566163283965382666'],['MET Command','1566165241316901047']]},
  las:{station:'Royal Crusade Hospital',image:'royal-crusade-hospital.jpg',channels:[
    ['LAS information hub','1566163746970280082'],['LAS training calendar','1566163762686202098'],
    ['LAS Command','1566165920576049452'],['HEMS handbooks','1577044959809376306']]},
  lfb:{station:'London Fire Brigade fleet',image:'vehicle-lfb-hybrid-fire-engine.jpg',channels:[
    ['LFB information hub','1566163662777876701'],['LFB training calendar','1566163677797687478'],['LFB Command','1566165807812186174']]},
  highways:{station:'National Highways fleet',image:'national-highways.png'},
  civilian:{station:'Civilian roleplay',image:'station-020522.jpg',channels:[['Civilian information hub','1566476598763454565']]},
  btp:{}, rnli:{}
};
const requestTypes = {
  training: {label:'training request',statuses:['Requested','Scheduled','Signed off','Declined']},
  applications: { label: 'application', statuses: ['Submitted', 'Under review', 'Approved', 'Declined'] },
  tickets: { label: 'support request', statuses: ['Open', 'In progress', 'Closed'] }
};

export function canReadChannel(auth, guild, roles, channel) {
  if (auth.id === guild.owner_id) return true;

  const memberRoles = new Set(auth.member.roles);
  let permissions = roles.filter(role => role.id === guildId || memberRoles.has(role.id))
    .reduce((flags, role) => flags | BigInt(role.permissions), 0n);
  if (permissions & administrator) return true;

  const overwrites = channel.permission_overwrites || [];
  const everyone = overwrites.find(item => item.type === 0 && item.id === guildId);
  if (everyone) permissions = (permissions & ~BigInt(everyone.deny)) | BigInt(everyone.allow);

  let allowed = 0n;
  let denied = 0n;
  for (const item of overwrites) {
    if (item.type === 0 && memberRoles.has(item.id)) {
      allowed |= BigInt(item.allow);
      denied |= BigInt(item.deny);
    }
  }
  permissions = (permissions & ~denied) | allowed;
  const member = overwrites.find(item => item.type === 1 && item.id === auth.id);
  if (member) permissions = (permissions & ~BigInt(member.deny)) | BigInt(member.allow);
  return (permissions & (viewChannel | readHistory)) === (viewChannel | readHistory);
}

export function createCommunity(config, discord, HttpError) {
  const cooldown = new Map();
  let applicationWrites = Promise.resolve();
  let hubRoster;
  let hubRosterExpires = 0;
  const prefix = 'TWL application setting ';

  async function audit(auth, action, result) {
    if (!config.portalLogsChannel) return result;
    try {
      const sent = await discord(`/channels/${config.portalLogsChannel}/messages`,{
        method:'POST',
        body:{content:`<@&${managementRole}> **Portal activity**\n${action}\nActor Discord ID: ${auth.id}`,
          allowed_mentions:{parse:[],roles:[managementRole]}}
      });
      if (sent) return result;
    } catch { /* The portal change has already been applied. */ }
    console.error('Portal audit delivery failed', auth.id, action);
    return {...result,message:result.message + ' Management notification could not be delivered.'};
  }

  function safeLink(value) {
    if (typeof value !== 'string' || value.length > 1200) return '';
    try {
      const url = new URL(value);
      return url.protocol === 'https:' && !url.username && !url.password ? url.href : '';
    } catch { return ''; }
  }

  async function applicationRecords() {
    const messages = await reviewChannel();
    const records = new Map();
    let before = '';
    do {
      const pins = await discord(messages + '/pins?limit=50' + (before ? '&before=' + encodeURIComponent(before) : ''));
      if (!Array.isArray(pins?.items)) throw new HttpError(502,'Could not read application settings.');
      for (const {message} of pins.items) {
        if (message?.author?.id !== config.clientId || !message.content?.startsWith(prefix)) continue;
        try {
          const entry = JSON.parse(message.content.slice(prefix.length));
          if (!records.has(entry.id)) records.set(entry.id, {...entry,messageId:message.id});
        } catch { /* Ignore unrelated or damaged pins. */ }
      }
      before = pins.has_more ? pins.items.at(-1)?.pinned_at : '';
      if (pins.has_more && !before) throw new HttpError(502,'Could not finish reading application settings.');
    } while (before);
    return {messages,records};
  }

  async function applicationOptions(auth) {
    const {records} = await applicationRecords();
    return {canEditLinks:auth.leadership, options:applicationTargets.map(target => {
      const record = records.get(target.id);
      const url = safeLink(record?.url);
      const open = Boolean(record?.open && url);
      return {id:target.id, department:target.department, name:target.name, open,
        hasLink:Boolean(url), canManage:Boolean(canManageApplication(auth,target)),
        ...(open && {url})};
    })};
  }

  async function applicationStatus() {
    const {records} = await applicationRecords();
    return {departments:applicationTargets.filter(target=>target.id===target.department).map(target=>{
      const entry=records.get(target.id);
      return {id:target.id,open:Boolean(entry?.open && safeLink(entry.url))};
    })};
  }

  async function departmentHubs(auth) {
    if (Date.now() >= hubRosterExpires) {
      hubRosterExpires = Date.now() + 60_000;
      hubRoster = listGuildMembers(guildPath,discord).catch(() => {
        hubRosterExpires = 0;
        return null;
      });
    }
    const [guild,roles,channels,members] = await Promise.all([
      discord(guildPath),discord(`${guildPath}/roles`),discord(`${guildPath}/channels`),hubRoster
    ]);
    if (!guild || !Array.isArray(roles) || !Array.isArray(channels)) throw new HttpError(502,'Could not load department resources.');
    const byId = new Map(channels.map(channel=>[channel.id,channel]));
    return {hubs:applicationTargets.filter(item=>item.id===item.department).map(({id,name})=>{
      const {station,image,channels:links=[]} = hubResources[id] || {};
      return {id,name,station,image,
        command:members ? departmentCommand(id,members,roles) : null,
        divisions:applicationTargets.filter(item=>item.department===id && item.id!==id).map(item=>item.name),
        training:trainingDivisions.some(item=>item.department===id),
        links:links.flatMap(([label,channelId])=>{
          const channel=byId.get(channelId);
          return channel && canReadChannel(auth,guild,roles,channel) ? [{label,url:`https://discord.com/channels/${guildId}/${channelId}`}] : [];
        })};
    })};
  }

  async function leadDashboard(auth) {
    const {leadScopes} = memberDevelopment(auth,[]);
    if (!leadScopes.length) throw new HttpError(403,'Division or service command access is required.');
    const scopeIds = new Set(leadScopes.map(scope=>scope.id));
    const [training,applications,schedule] = await Promise.allSettled([
      list(auth,'training'),applicationOptions(auth),calendar(auth)
    ]);
    const terms = new Set(leadScopes.flatMap(({id,name})=>[id.replace(/-/g,' '),name.split(' — ')[0].toLowerCase()]));
    return {
      requests:training.status==='fulfilled' ? training.value.records
        .filter(record=>scopeIds.has(record.division) && record.reviewStatuses?.length && ['Requested','Scheduled'].includes(record.status))
        .map(({id,subject,status,date,division})=>({id,subject,status,date,division})) : null,
      applications:applications.status==='fulfilled' ? applications.value.options
        .filter(option=>scopeIds.has(option.id) && option.open)
        .map(({id,name})=>({id,name})) : null,
      events:schedule.status==='fulfilled' ? schedule.value.events.filter(event=>{
        const words = (' ' + event.name.toLowerCase().replace(/[^a-z0-9]+/g,' ') + ' ');
        return [...terms].some(term=>words.includes(' ' + term + ' '));
      }) : null
    };
  }

  function updateApplication(auth,data) {
    const target = applicationTargets.find(item => item.id === data.id);
    if (!target || typeof data.open !== 'boolean') throw new HttpError(400,'Select an application and status.');
    if (!canManageApplication(auth,target) || ('url' in data && !auth.leadership)) {
      throw new HttpError(403,'You cannot change this application setting.');
    }
    const pending = applicationWrites.then(async () => {
      const {messages,records} = await applicationRecords();
      const old = records.get(target.id);
      const url = 'url' in data ? safeLink(data.url) : safeLink(old?.url);
      if (('url' in data && !url) || (data.open && !url)) {
        throw new HttpError(400,'Add a valid HTTPS application link before opening.');
      }
      const body = {content:prefix + JSON.stringify({id:target.id,open:data.open,url}), allowed_mentions:{parse:[]}, flags:4};
      if (old) {
        if (!await discord(messages + '/' + old.messageId,{method:'PATCH',body})) {
          throw new HttpError(502,'Could not save application settings.');
        }
      } else {
        const message = await discord(messages,{method:'POST',body});
        if (!message?.id || !await discord(messages + '/pins/' + message.id,{method:'PUT'})) {
          throw new HttpError(502,'Could not save application settings.');
        }
      }
      const action = 'url' in data ? 'Updated the application link' : data.open ? 'Opened applications' : 'Closed applications';
      return audit(auth,`${action} for ${target.name}.`,{message:'Application settings saved.'});
    });
    applicationWrites = pending.catch(() => {});
    return pending;
  }

  async function reviewChannel() {
    if (!config.applicationsChannel) throw new HttpError(404, 'Portal submissions are not open.');
    const channel = await discord(`/channels/${config.applicationsChannel}`);
    const overwrites = channel?.permission_overwrites || [];
    const everyone = overwrites.find(item => item.type === 0 && item.id === guildId);
    const leakedAccess = overwrites.some(item => (BigInt(item.allow) & viewChannel)
      && !(item.type === 0 && (leadershipRoles.has(item.id) || reviewManagementRoles.has(item.id)))
      && !(item.type === 1 && (leaders.has(item.id) || item.id === config.clientId || item.id === formerPortalBot)));
    if (channel?.guild_id !== guildId || channel.type !== 0 || !everyone || !(BigInt(everyone.deny) & viewChannel) || leakedAccess) {
      throw new HttpError(503, 'The private review channel is unavailable.');
    }
    return `/channels/${channel.id}/messages`;
  }

  function recordFrom(message, kind) {
    if (message?.author?.id !== config.clientId || !isSnowflake(message.id)) return null;
    const embed = message.embeds?.[0];
    const prefix = `Western Line portal | ${kind} | `;
    const marker = embed?.footer?.text;
    const requester = typeof marker === 'string' && marker.startsWith(prefix) ? marker.slice(prefix.length) : '';
    const status = embed?.fields?.find(field => field.name === 'Status')?.value;
    if (!isSnowflake(requester) || !requestTypes[kind].statuses.includes(status)) return null;
    const record = { id: message.id, subject: embed.title, detail: embed.description, status, requester, date: message.timestamp };
    if (kind === 'training') {
      record.division = embed.fields.find(field=>field.name==='Division')?.value;
      record.signOff = embed.fields.find(field=>field.name==='Sign-off')?.value;
    }
    return record;
  }

  async function submit(auth, kind, data) {
    const { label, statuses } = requestTypes[kind];
    const detail = typeof data.message === 'string' ? data.message.trim() : '';
    const training = kind === 'training' ? trainingDivisions.find(item=>item.id===data.division) : undefined;
    const subject = kind === 'training' ? training?.name : kind === 'applications' ? departments.get(data.department)
      : typeof data.subject === 'string' ? data.subject.trim() : '';
    if (!subject || subject.length < 5 || subject.length > 90 || detail.length < 30 || detail.length > 1000) {
      throw new HttpError(400, 'Select a department or enter a subject, and write 30 to 1,000 characters.');
    }
    const path = await reviewChannel();
    const now = Date.now();
    const key = `${kind}:${auth.id}`;
    for (const [id, until] of cooldown) if (until <= now) cooldown.delete(id);
    if (cooldown.has(key)) throw new HttpError(429, `Please wait a minute before sending another ${label}.`);
    cooldown.set(key, now + 60000);
    const clean = detail.replace(/[`*_~|>]/g, char => '\\' + char);
    try {
      const message = await discord(path, {
        method: 'POST',
        body: {
          allowed_mentions: { parse: [] },
          content: `**Western Line portal ${label}**\n${kind === 'applications' ? 'Department: ' + subject + '\n' : ''}Requester Discord ID: ${auth.id}`,
          embeds: [{
            title: subject, description: clean, fields: [{name:'Status',value:statuses[0]}, ...(training ? [{name:'Division',value:training.id}] : [])],
            footer: {text:`Western Line portal | ${kind} | ${auth.id}`}
          }]
        }
      });
      if (!message) throw new HttpError(502, `Could not deliver the ${label}.`);
    } catch (error) {
      cooldown.delete(key);
      throw error;
    }
    return {message:`${label[0].toUpperCase() + label.slice(1)} sent to the review team in Discord.`};
  }

  async function list(auth, kind) {
    const path = await reviewChannel();
    const messages = await discord(`${path}?limit=100`);
    if (!Array.isArray(messages)) throw new HttpError(502, 'Could not read the review queue.');
    if (kind === 'training') return {divisions:trainingDivisions.map(({id,name})=>({id,name})),statuses:[],records:
      messages.map(message=>recordFrom(message,kind)).filter(Boolean).flatMap(record=>{
        const reviewer = record.requester !== auth.id && canReviewTraining(auth,record.division);
        return reviewer || record.requester === auth.id ? [{...record,reviewStatuses:reviewer && !record.signOff ? requestTypes.training.statuses : []}] : [];
      })};
    return {
      records: messages.map(message => recordFrom(message, kind)).filter(record => record && (record.requester === auth.id || auth.leadership)),
      statuses: auth.leadership ? requestTypes[kind].statuses : []
    };
  }

  async function review(auth, kind, data) {
    if (kind !== 'training' && !auth.leadership) throw new HttpError(403, 'Only Western Line leadership can review submissions.');
    if (!isSnowflake(data.id) || !requestTypes[kind].statuses.includes(data.status)) {
      throw new HttpError(400, 'Select a valid request and status.');
    }
    const path = `${await reviewChannel()}/${data.id}`;
    const message = await discord(path);
    const record = recordFrom(message, kind);
    if (!record) throw new HttpError(404, 'This portal request could not be found.');
    if (kind === 'training' && (record.requester === auth.id || !canReviewTraining(auth,record.division))) {
      throw new HttpError(403,'Only an eligible reviewer for this division can update this training request.');
    }
    if (kind === 'training' && record.signOff) throw new HttpError(409,'This training sign-off was already recorded.');
    const { title, description, footer } = message.embeds[0];
    const fields = [{name:'Status',value:data.status}];
    if (kind === 'training') {
      fields.push({name:'Division',value:record.division});
      if (data.status === 'Signed off') fields.push({name:'Sign-off',value:`${new Date().toISOString().slice(0,10)} · Discord ID ${auth.id}`});
    }
    const updated = await discord(path, {
      method: 'PATCH',
      body: {embeds:[{title,description,footer:{text:footer.text},fields}],allowed_mentions:{parse:[]}}
    });
    if (!updated) throw new HttpError(404, 'This portal request could not be found.');
    return {message:'Status updated.'};
  }

  async function announcements(auth) {
    if (!config.announcementsChannel) throw new HttpError(404, 'Announcements are not enabled.');
    const [guild, roles, channel] = await Promise.all([
      discord(guildPath), discord(`${guildPath}/roles`), discord(`/channels/${config.announcementsChannel}`)
    ]);
    if (!guild || !Array.isArray(roles) || channel?.guild_id !== guildId || ![0,5].includes(channel.type)) {
      throw new HttpError(503, 'The announcements channel is unavailable.');
    }
    if (!auth.leadership && !canReadChannel(auth, guild, roles, channel)) {
      throw new HttpError(403, 'Your Discord account needs access to the announcements channel.');
    }
    const messages = await discord(`/channels/${channel.id}/messages?limit=12`);
    if (!Array.isArray(messages)) throw new HttpError(502, 'Could not read Discord announcements.');
    return { posts:messages.filter(message => isSnowflake(message.id) && [0,19].includes(message.type)).map(message => ({
      id:message.id,
      text:[message.content,...(message.embeds || []).flatMap(embed=>[embed.title,embed.description])].filter(Boolean).join('\n').slice(0,2500),
      date:message.timestamp,
      url:`https://discord.com/channels/${guildId}/${channel.id}/${message.id}`
    })) };
  }

  async function calendar(auth) {
    const events = await discord(`${guildPath}/scheduled-events`);
    if (!Array.isArray(events)) throw new HttpError(502, 'Could not read Discord events.');
    const upcoming = events.filter(event => isSnowflake(event.id) && event.guild_id === guildId
      && [1,2].includes(event.status) && typeof event.name === 'string'
      && Number.isFinite(Date.parse(event.scheduled_start_time)));
    let canView = event => event.entity_type === 3 && event.channel_id === null;
    if (upcoming.some(event => isSnowflake(event.channel_id))) {
      const [guild, roles, channels] = await Promise.all([
        discord(guildPath), discord(`${guildPath}/roles`), discord(`${guildPath}/channels`)
      ]);
      if (guild && Array.isArray(roles) && Array.isArray(channels)) {
        const byId = new Map(channels.map(channel => [channel.id,channel]));
        const external = canView;
        canView = event => {
          const channel = byId.get(event.channel_id);
          return external(event) || Boolean(channel && canReadChannel(auth,guild,roles,channel));
        };
      }
    }
    const visible = upcoming.filter(canView)
      .sort((a,b) => Date.parse(a.scheduled_start_time) - Date.parse(b.scheduled_start_time));
    const present = event => ({
      name:event.name, startsAt:event.scheduled_start_time, active:event.status === 2,
      url:`https://discord.com/events/${guildId}/${event.id}`
    });
    const patrol = visible.find(event=>/\bpatrol\b/i.test(event.name));
    return {events:visible.slice(0,8).map(present),nextPatrol:patrol ? present(patrol) : null};
  }

  return {submit, list, review, announcements, calendar, applicationOptions, applicationStatus, departmentHubs, leadDashboard, updateApplication, audit};
}
