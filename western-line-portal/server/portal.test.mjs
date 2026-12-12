import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { readConfig, guildId } from './config.mjs';
import { createHandler } from './index.mjs';
import { applicationTargets, canManageApplication, departmentCommand, roleAccess } from './qualifications.mjs';

const leader = '703990442894688356';
const member = '123450000000000001';
const role = '123450000000000002';
const adminRole = '123450000000000003';
const channel = '123450000000000004';
const announcements = '123450000000000006';
const announcementId = '123450000000000007';
const supervisor = '123450000000000008';
const developer = '123450000000000009';
const ownerRole = '1566156649159335936';
const developerRole = '1566156709280489562';
const sergeantRole = '1566154426022887615';
const erptRole = '1566282682806177856';
const erptQualification = '1566282740066689077';
const rtpcQualification = '1576287112985055335';
const bridge = 'fake-fivem-bridge-key-for-testing-only';
const origin = 'https://portal.example.test';
const config = readConfig({
  PUBLIC_ORIGIN:origin, DISCORD_CLIENT_ID:'123450000000000005', DISCORD_CLIENT_SECRET:'fake-secret',
  DISCORD_BOT_TOKEN:'fake-bot-test-token', SESSION_SECRET:'fake-session-key-for-integration-tests-only',
  MANAGEABLE_ROLE_IDS:`${role},${adminRole},${developerRole}`, APPLICATIONS_CHANNEL_ID:channel,
  ANNOUNCEMENTS_CHANNEL_ID:announcements, FIVEM_BRIDGE_SECRET:bridge,
  PORTAL_LOGS_CHANNEL_ID:'123450000000000055'
});

test('Render uses its public HTTPS URL and can boot before Discord is connected', () => {
  const env = {
    PORT:'10000',
    RENDER_EXTERNAL_URL:'https://twl-member-portal.onrender.com',
    SESSION_SECRET:'fake-session-key-for-integration-tests-only',
    DISCORD_CLIENT_ID:'123450000000000005'
  };
  const preview = readConfig(env);
  assert.equal(preview.configured,false);
  assert.equal(preview.port,10000);
  assert.equal(preview.secure,true);
  assert.equal(preview.redirectUri,'https://twl-member-portal.onrender.com/auth/callback');
  assert.equal(readConfig({...env, PUBLIC_ORIGIN:origin}).origin, origin);
  assert.throws(() => readConfig({...env, DISCORD_CLIENT_SECRET:'fake-secret'}), /Set DISCORD_CLIENT_ID/);
  assert.equal(readConfig({
    ...env, DISCORD_CLIENT_SECRET:'fake-secret', DISCORD_BOT_TOKEN:'fake-bot-test-token'
  }).configured,true);
});

test('Discord authentication, division qualifications, community reviews and FiveM activity', async t => {
  const membership = new Map([
    [leader,{user:{username:'sean'},roles:[role,ownerRole]}],
    [member,{user:{username:'member'},roles:[]}],
    [supervisor,{user:{username:'supervisor'},roles:[sergeantRole,erptRole]}],
    [developer,{user:{username:'developer'},roles:[developerRole]}]
  ]);
  const mutations = [];
  const records = [];
  const audits = [];
  const pins = new Set();
  let isChannelPrivate = true;
  async function discordTestDouble(url, {method, body, headers}) {
    assert.equal(new URL(url).hostname, 'discord.com');
    assert.match(headers['User-Agent'], /^DiscordBot \(/);
    const requestUrl = new URL(url);
    const path = requestUrl.pathname.replace('/api/v10','');
    if (path === '/oauth2/token') {
      assert.equal(body.get('redirect_uri'), origin + '/auth/callback');
      return Response.json({access_token:body.get('code')});
    }
    if (path === '/users/@me') return Response.json({id:headers.Authorization.slice(7)});
    assert.equal(headers.Authorization, 'Bot fake-bot-test-token');
    const base = `/guilds/${guildId}`;
    if (path === base) return Response.json({owner_id:leader});
    if (path === base + '/members') return Response.json([
      {user:{id:leader,username:'owner'},roles:[ownerRole]},
      {user:{id:developer,username:'developer'},roles:[developerRole,'1575717309044236358']},
      {user:{id:member,username:'member'},roles:['1581077142173782056','1581379503849218130','1566156669463822377']}
    ]);
    if (path === base + '/scheduled-events') {
      const event = {guild_id:guildId,status:1,scheduled_start_time:'2028-01-01T12:00:00Z'};
      return Response.json([
        {...event,id:'123450000000000016',name:'Community patrol',entity_type:3,channel_id:null},
        {...event,id:'123450000000000017',name:'Restricted training',entity_type:2,channel_id:channel}
      ]);
    }
    if (path === base + '/channels') return Response.json([
      {id:channel,type:2,permission_overwrites:[{id:guildId,type:0,allow:'0',deny:'1024'}]}
    ]);
    if (path === base + '/roles') {
      return Response.json([
        {id:role,name:'MET Member',permissions:'0',position:2},
        {id:adminRole,name:'Admin',permissions:'8',position:3},
        {id:developerRole,name:'Developer',permissions:'0',position:4},
        {id:ownerRole,name:'Owner',permissions:'8',position:10},
        {id:'1575717309044236358',name:'Developer Consultant',permissions:'0',position:5},
        {id:'1581379503849218130',name:'Senior Management',permissions:'0',position:8},
        {id:'1581077142173782056',name:'Management',permissions:'0',position:7},
        {id:'1566156669463822377',name:'Administrator',permissions:'8',position:6},
        {id:erptQualification,name:'Standard Response Driver',permissions:'0',position:1},
        {id:rtpcQualification,name:'TPAC Qualified',permissions:'0',position:1}
      ]);
    }
    const target = path.match(/\/members\/([0-9]+)(?:\/roles\/([0-9]+))?$/);
    if (target && method === 'GET') {
      return membership.has(target[1]) ? Response.json(membership.get(target[1])) : new Response(null,{status:404});
    }
    if (target && ['PUT','DELETE'].includes(method)) {
      mutations.push({path,method,headers});
      const current = new Set(membership.get(target[1]).roles);
      if (method === 'PUT') current.add(target[2]);
      else current.delete(target[2]);
      membership.get(target[1]).roles = [...current];
      return new Response(null,{status:204});
    }
    if (path === `/channels/${channel}`) {
      return Response.json({id:channel,guild_id:guildId,type:0,
        permission_overwrites:[
          {id:guildId,type:0,allow:'0',deny:isChannelPrivate ? '1024' : '0'},
          {id:ownerRole,type:0,allow:'1024',deny:'0'},
          {id:'1566156659204563014',type:0,allow:'1024',deny:'0'},
          {id:'1581379503849218130',type:0,allow:'1024',deny:'0'},
          {id:'1581077142173782056',type:0,allow:'1024',deny:'0'}
        ]});
    }
    if (path === `/channels/${announcements}`) {
      return Response.json({id:announcements,guild_id:guildId,type:5,
        permission_overwrites:[{id:guildId,type:0,allow:'0',deny:'1024'}]});
    }
    if (path === `/channels/${announcements}/messages`) {
      assert.equal(requestUrl.searchParams.get('limit'),'12');
      return Response.json([{id:announcementId,type:0,content:'Server opening',timestamp:'2026-11-24T18:00:00Z'}]);
    }
    if (path === `/channels/${channel}/messages`) {
      if (method === 'GET') return Response.json(records);
      mutations.push({path,method,body:JSON.parse(body)});
      const record = {id:`1234500000000001${String(records.length).padStart(2,'0')}`,
        author:{id:config.clientId},timestamp:'2026-11-24T18:00:00Z',...JSON.parse(body)};
      records.push(record);
      return Response.json(record);
    }
    if (path === '/channels/123450000000000055/messages') {
      audits.push(JSON.parse(body));
      return Response.json({id:'123450000000000056'});
    }
    if (path === `/channels/${channel}/messages/pins`) {
      return Response.json({items:records.filter(record => pins.has(record.id)).map(message => ({message})),has_more:false});
    }
    if (path.startsWith(`/channels/${channel}/messages/pins/`)) {
      pins.add(path.split('/').at(-1));
      return new Response(null,{status:204});
    }
    if (path.startsWith(`/channels/${channel}/messages/`)) {
      const record = records.find(item => path.endsWith('/'+item.id));
      if (!record) return new Response(null,{status:404});
      if (method === 'PATCH') Object.assign(record,JSON.parse(body));
      return Response.json(record);
    }
    assert.fail(`Unexpected Discord request: ${method} ${path}`);
  }
  const server = createServer(createHandler(config, discordTestDouble)).listen(0,'127.0.0.1');
  t.after(() => server.close());
  await once(server,'listening');
  const base = 'http://127.0.0.1:' + server.address().port;
  const get = (path,cookie) => fetch(base + path, {redirect:'manual',headers:cookie ? {Cookie:cookie} : {}});
  const post = (path,cookie,body,requestOrigin = origin) => fetch(base + path,{
    method:'POST',headers:{Cookie:cookie,Origin:requestOrigin,'Content-Type':'application/json'},body:JSON.stringify(body)
  });
  async function login(id, {validState = true, applications = false} = {}) {
    const start = await get('/auth/discord' + (applications ? '?view=applications' : ''));
    const auth = new URL(start.headers.get('Location'));
    assert.equal(auth.searchParams.get('scope'),'identify');
    const challenge = start.headers.get('Set-Cookie').split(';')[0];
    assert.match(start.headers.get('Set-Cookie'),/HttpOnly; SameSite=Lax; Max-Age=600; Secure/);
    const state = validState ? auth.searchParams.get('state') : 'forged';
    return get(`/auth/callback?code=${id}&state=${state}`,challenge);
  }
  function session(response) {
    assert.equal(response.headers.get('Location'),'/portal.html');
    const cookie = response.headers.getSetCookie().find(value => value.startsWith('__Host-twl_session='));
    assert.match(cookie,/HttpOnly; SameSite=Lax; Max-Age=28800; Secure/);
    return cookie.split(';')[0];
  }

  assert.equal((await get('/')).status,200);
  const dashboard = await get('/portal.html');
  assert.equal(dashboard.status,200);
  assert.match(await dashboard.text(), /class="portal-dashboard"/);
  const dashboardStyle = await get('/portal.css?v=2');
  assert.equal(dashboardStyle.status,200);
  assert.match(dashboardStyle.headers.get('Content-Type'), /^text\/css/);
  assert.equal((await get('/media/roundel.png')).status,200);
  assert.equal((await get('/.env')).status,404);
  assert.equal((await get('/api/me')).status,401);
  const directory = await (await get('/api/team')).json();
  assert.deepEqual(directory.ownership.map(item=>item.id),[leader]);
  assert.deepEqual(directory.developers.map(item=>item.position),['Developer Consultant']);
  assert.deepEqual(directory.staff,[]);
  assert.deepEqual(directory.management.map(item=>item.position),['Senior Management']);
  assert.deepEqual(directory.administrators,[]);
  assert.equal((await login(leader,{validState:false})).headers.get('Location'),'/portal.html?auth=expired');
  assert.equal((await login(leader,{applications:true})).headers.get('Location'),'/portal.html#applications');
  assert.equal((await login('123450000000000099')).headers.get('Location'),'/portal.html?auth=not_member');

  const leaderSession = session(await login(leader));
  const memberSession = session(await login(member));
  const profile = await (await get('/api/me',leaderSession)).json();
  assert.deepEqual(profile.roles,[{id:ownerRole,name:'Owner'},{id:role,name:'MET Member'}]);
  assert.equal(profile.leadership,true);
  assert.deepEqual(profile.manageableRoles.map(item => item.id),[role,erptQualification,rtpcQualification]);
  assert.equal(profile.manageableRoles.find(item => item.id === erptQualification).groupId,'erpt');
  for (const [department, group] of [['met','dsu'],['las','hems'],['lfb','usar']]) {
    assert.ok(profile.roleDepartments.find(item => item.id === department).groups.some(item => item.id === group));
    assert.ok(!profile.manageableRoles.some(item => item.groupId === group));
  }
  assert.equal((await get('/api/me',leaderSession+'invalid')).status,401);
  const change = {userId:member,roleId:role,action:'add'};
  assert.equal((await post('/api/roles',memberSession,change)).status,403);
  assert.equal((await post('/api/roles',leaderSession,change,'https://other.example.test')).status,403);
  assert.equal((await post('/api/roles',leaderSession,{...change,roleId:adminRole})).status,403);
  assert.equal(mutations.length,0);
  assert.equal((await post('/api/roles',leaderSession,change)).status,200);
  assert.match(mutations[0].headers['X-Audit-Log-Reason'], new RegExp(leader));
  assert.deepEqual((await (await get('/api/me',memberSession)).json()).roles,[{id:role,name:'MET Member'}]);
  assert.equal((await post('/api/roles',leaderSession,{...change,action:'remove'})).status,200);
  assert.deepEqual((await (await get('/api/me',memberSession)).json()).roles,[]);

  const application = {department:'LAS',message:'I would like to join for ambulance roleplay. @everyone'};
  isChannelPrivate = false;
  assert.equal((await post('/api/applications',memberSession,application)).status,503);
  isChannelPrivate = true;
  assert.equal((await post('/api/applications',memberSession,application)).status,200);
  assert.deepEqual(mutations[2].body.allowed_mentions,{parse:[]});
  assert.match(mutations[2].body.content,/London Ambulance Service/);
  assert.equal((await post('/api/applications',memberSession,application)).status,429);
  const support = {subject:'Trouble getting in',message:'Could someone help me connect to the FiveM server?'};
  assert.equal((await post('/api/tickets',memberSession,support)).status,200);
  assert.equal((await post('/api/tickets',leaderSession,support)).status,200);
  const own = await (await get('/api/tickets',memberSession)).json();
  assert.equal(own.records.length,1);
  assert.deepEqual(own.statuses,[]);
  const queue = await (await get('/api/tickets',leaderSession)).json();
  assert.equal(queue.records.length,2);
  const review = {id:own.records[0].id,status:'Closed'};
  assert.equal((await post('/api/tickets/review',memberSession,review)).status,403);
  assert.equal((await post('/api/applications/review',leaderSession,{...review,status:'Approved'})).status,404);
  assert.equal((await post('/api/tickets/review',leaderSession,review)).status,200);
  assert.equal((await (await get('/api/tickets',memberSession)).json()).records[0].status,'Closed');
  assert.equal((await get('/api/announcements',memberSession)).status,403);
  assert.equal((await (await get('/api/announcements',leaderSession)).json()).posts[0].text,'Server opening');
  const option = async () => (await (await get('/api/application-options',memberSession)).json()).options.find(o => o.id === 'met');
  const applicationLink = 'https://example.test/met';
  assert.equal((await post('/api/application-options',memberSession,{id:'met',open:true,url:applicationLink})).status,403);
  assert.equal((await post('/api/application-options',leaderSession,{id:'met',open:false,url:applicationLink})).status,200);
  assert.equal((await option()).url,undefined);
  assert.equal((await post('/api/application-options',leaderSession,{id:'met',open:true})).status,200);
  assert.equal((await option()).url,applicationLink);
  const publicStatus = await (await get('/api/application-status')).json();
  assert.deepEqual(publicStatus.departments.find(dept=>dept.id==='met'),{id:'met',open:true});
  assert.ok(!JSON.stringify(publicStatus).includes(applicationLink));
  assert.equal((await post('/api/application-options',leaderSession,{id:'met',open:false})).status,200);
  assert.equal((await option()).url,undefined);
  assert.ok(audits.some(log=>log.content.includes('Closed applications for Metropolitan Police Service')));
  assert.ok(audits.every(log=>!log.content.includes(applicationLink) && log.allowed_mentions.roles[0] === '1566156659204563014'));
  assert.equal((await get('/api/calendar')).status,401);
  assert.deepEqual((await (await get('/api/calendar',memberSession)).json()).events.map(event => event.name),['Community patrol']);
  assert.equal((await (await get('/api/calendar',leaderSession)).json()).events.length,2);

  const supervisorSession = session(await login(supervisor));
  const developerSession = session(await login(developer));
  assert.equal((await post('/api/training',memberSession,{division:'erpt',message:'I would like training and can attend this weekend.'})).status,200);
  const trainingList = async cookie => (await (await get('/api/training',cookie)).json()).records;
  const [request] = await trainingList(supervisorSession);
  assert.equal(request.division,'erpt');
  assert.equal((await get('/api/lead-dashboard',memberSession)).status,403);
  assert.equal((await get('/api/lead-dashboard',supervisorSession)).status,403);
  membership.get(supervisor).roles.push('1566282684437766267');
  const leadDashboard = await (await get('/api/lead-dashboard',supervisorSession)).json();
  assert.deepEqual(leadDashboard.requests.map(item=>item.division),['erpt']);
  assert.deepEqual(leadDashboard.applications,[]);
  assert.deepEqual(leadDashboard.events,[]);
  const scopeProfile = await (await get('/api/me',supervisorSession)).json();
  assert.deepEqual(scopeProfile.development.memberships.map(item=>item.id),['erpt']);
  assert.deepEqual(scopeProfile.development.leadScopes.map(item=>item.id),['erpt']);
  assert.ok(scopeProfile.development.trainingPlan[0].qualifications.some(item=>item.name==='Standard Response Driver' && !item.held));
  assert.ok(request.reviewStatuses.includes('Signed off'));
  assert.deepEqual((await trainingList(memberSession))[0].reviewStatuses,[]);
  assert.equal((await post('/api/training/review',memberSession,{id:request.id,status:'Signed off'})).status,403);
  assert.equal((await post('/api/training/review',supervisorSession,{id:request.id,status:'Signed off'})).status,200);
  assert.ok((await trainingList(memberSession))[0].signOff.includes(supervisor));
  assert.equal((await post('/api/training/review',supervisorSession,{id:request.id,status:'Declined'})).status,409);
  const hubs = await (await get('/api/department-hubs',memberSession)).json();
  assert.equal(hubs.hubs.length,7);
  assert.equal((await (await get('/api/me',developerSession)).json()).leadership,true);
  assert.equal((await (await get('/api/tickets',developerSession)).json()).records.length,2);
  const supervisorProfile = await (await get('/api/me',supervisorSession)).json();
  assert.deepEqual(supervisorProfile.manageableRoles,
    [{id:erptQualification,name:'Standard Response Driver',groupId:'erpt'}]);
  assert.deepEqual(supervisorProfile.roleDepartments.map(department => [department.id, ...department.groups.map(group => group.id)]),
    [['met','erpt']]);
  const qualification = {userId:member,roleId:erptQualification,action:'add'};
  assert.equal((await post('/api/roles',supervisorSession,qualification)).status,403);
  membership.get(member).roles.push(erptRole);
  assert.equal((await post('/api/roles',supervisorSession,{...qualification,roleId:rtpcQualification})).status,403);
  assert.equal((await post('/api/roles',supervisorSession,{...qualification,userId:supervisor})).status,403);
  assert.equal((await post('/api/roles',developerSession,{...qualification,roleId:developerRole})).status,403);
  assert.equal((await post('/api/roles',supervisorSession,qualification)).status,200);
  assert.ok(membership.get(member).roles.includes(erptQualification));
  assert.equal((await post('/api/roles',supervisorSession,{...qualification,action:'remove'})).status,200);
  assert.ok(!membership.get(member).roles.includes(erptQualification));
  membership.get(supervisor).roles = [erptRole];
  assert.equal((await post('/api/roles',supervisorSession,qualification)).status,403);
  assert.equal((await post('/api/roles',developerSession,{...qualification,roleId:rtpcQualification})).status,200);

  const observedAt = Date.now();
  const player = {discordId:member, observedAt, trackedSince:observedAt - 100000,
    playSeconds:60, online:true, character:'saved', cadAvailable:true,
    incidents:[{id:1,status:'Assigned',priority:'Emergency',location:'Do not expose'}]};
  const syncPayload = (value, data) => fetch(base + '/api/fivem/sync',{
    method:'POST',headers:{Authorization:`Bearer ${value}`,'Content-Type':'application/json'},body:JSON.stringify(data)
  });
  const sync = (value, players) => syncPayload(value, {players});
  assert.equal((await get('/api/fivem')).status,401);
  assert.equal((await (await get('/api/fivem',memberSession)).json()).connected,false);
  assert.equal((await syncPayload('incorrect',{heartbeat:true})).status,401);
  assert.equal((await syncPayload(bridge,{heartbeat:true})).status,200);
  const bridgeStatus = await (await get('/api/fivem',memberSession)).json();
  assert.equal(bridgeStatus.connected,true);
  assert.ok(bridgeStatus.lastSyncAt >= observedAt);
  assert.equal(bridgeStatus.player,null);
  assert.equal((await sync('incorrect',[player])).status,401);
  assert.equal((await sync(bridge,[player,{...player}])).status,400);
  assert.equal((await sync(bridge,[player])).status,200);
  const activity = await (await get('/api/fivem',memberSession)).json();
  assert.equal(activity.player.playSeconds,60);
  assert.deepEqual(activity.player.incidents,[{id:1,status:'Assigned',priority:'Emergency'}]);
  const fleetPayload = {discordId:member,observedAt,limited:false,rows:[
    {name:'Response car',category:'Police',allowed:false,reason:'Go on duty first',spawnCode:'private'}
  ]};
  const pushFleet = token => fetch(base + '/api/fivem/fleet', {
    method:'POST',headers:{Authorization:'Bearer ' + token,'Content-Type':'application/json'},body:JSON.stringify(fleetPayload)
  });
  assert.equal((await pushFleet('wrong')).status,401);
  assert.equal((await pushFleet(bridge)).status,200);
  assert.deepEqual((await (await get('/api/fivem/fleet',memberSession)).json()).snapshot.rows,
    [{name:'Response car',category:'Police',allowed:false,reason:'Go on duty first'}]);
  assert.equal((await (await get('/api/fivem',memberSession)).json()).fleetCurrent,true);
  assert.equal((await (await get('/api/fivem/fleet?id=' + member,leaderSession)).json()).snapshot,null);
  assert.equal((await (await get(`/api/fivem?id=${member}`,leaderSession)).json()).player,null);
  const offline = {...player, observedAt:observedAt + 1000, online:false, cadAvailable:false, incidents:undefined};
  assert.equal((await sync(bridge,[offline])).status,200);
  assert.equal((await sync(bridge,[player])).status,200);
  const latest = await (await get('/api/fivem',memberSession)).json();
  assert.equal(latest.player.online,false);
  assert.equal(latest.fleetCurrent,false);
  assert.equal(latest.fleetCheckedAt,observedAt);
  assert.equal((await (await get('/api/fivem/fleet',memberSession)).json()).snapshot,null);
  assert.deepEqual(latest.player.incidents,[]);

  membership.delete(member);
  assert.equal((await get('/api/me',memberSession)).status,403);
  const logout = await post('/api/logout',leaderSession,{});
  assert.match(logout.headers.get('Set-Cookie'),/Max-Age=0; Secure/);
});

test('application command and service assignment scopes', () => {
  const auth = (...roles) => ({leadership:false,member:{roles}});
  const target = id => applicationTargets.find(item=>item.id===id);
  assert.ok(canManageApplication(auth('1566154327612072046',erptRole),target('erpt')));
  assert.ok(canManageApplication(auth('1566282684437766267'),target('erpt')));
  assert.ok(!canManageApplication(auth('1566282684437766267'),target('rtpc')));
  assert.ok(!canManageApplication(auth('1566282684437766267'),target('met')));
  assert.ok(canManageApplication(auth('1566282708919787570'),target('hart')));
  assert.ok(canManageApplication(auth('1566282733976559798'),target('water-rescue')));
  assert.ok(!canManageApplication(auth(sergeantRole,erptRole),target('erpt')));
  assert.ok(!canManageApplication(auth('1566154327612072046',erptRole),target('rtpc')));
  for (const metCommand of ['1577104231658299468','1577104226155495504','1566153572687675402']) {
    assert.ok(canManageApplication(auth(metCommand),target('met')));
    assert.ok(canManageApplication(auth(metCommand),target('rtpc')));
    assert.ok(!canManageApplication(auth(metCommand),target('las')));
    assert.ok(!canManageApplication(auth(metCommand),target('rnli')));
  }
  const lasLead = auth('1566156216265211914');
  assert.ok(canManageApplication(lasLead,target('btp')));
  assert.ok(roleAccess(lasLead,{id:'1566151585590157564'},new Set()));
  assert.equal(roleAccess(lasLead,{id:rtpcQualification},new Set()),null);
  assert.equal(roleAccess(lasLead,{id:'1566156216265211914'},new Set()),null);
});

test('hub contacts require rank and the specific division command role', () => {
  const rank = {id:sergeantRole,name:'MPS | Sergeant',position:194};
  const silver = {id:'1577104231658299468',name:'MET | Silver Command',position:201};
  const superintendent = {id:'1566154137798709268',name:'MPS | Superintendent',position:198};
  const memberItem = (id,username,roles) => ({user:{id,username},roles});
  const roster = departmentCommand('met',[
    memberItem(member,'rank-only',[rank.id,erptRole]),
    memberItem(supervisor,'erpt-command',[rank.id,'1566282684437766267']),
    memberItem(leader,'chief',[silver.id,rank.id,'1566282684437766267']),
    memberItem(developer,'senior',[superintendent.id,rank.id,'1566282684437766267'])
  ],[rank,silver,superintendent]);
  assert.deepEqual(roster.leads.map(person=>person.username),['chief']);
  assert.deepEqual(roster.divisions.find(division=>division.name.startsWith('ERPT')).contacts.map(person=>[person.username,person.rank]),
    [['erpt-command','Sergeant']]);
});

test('LAS and LFB service leads appear only in service command', () => {
  for (const [service,junior,senior,command] of [
    ['las','1566156247462576179','1566156216265211914','1566282708919787570'],
    ['lfb','1566156036128247848','1577109088033050717','1566282733976559798']
  ]) {
    const result = departmentCommand(service,[
      {user:{id:member,username:'division'},roles:[junior,command]},
      {user:{id:leader,username:'service'},roles:[junior,senior,command]}
    ],[{id:junior,name:'Division rank',position:1},{id:senior,name:'Service command',position:2}]);
    assert.deepEqual(result.leads.map(person=>person.username),['service']);
    assert.deepEqual(result.divisions.flatMap(group=>group.contacts.map(person=>person.username)),['division']);
  }
});
