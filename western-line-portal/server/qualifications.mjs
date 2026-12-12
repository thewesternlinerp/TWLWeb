import serviceRoles from './service-role-ids.mjs';

export const leadershipRoles = new Set([
  '1566156649159335936', // Owner
  '1566282677709967452', // Co-Owner
  '1566156709280489562'  // Developer
]);

const metRanks = [
  '1566154426022887615', // Sergeant
  '1566154327612072046', '1566154231621226726', '1566154137798709268',
  '1566154060749475861', '1566153928570179774', '1566153841269936218',
  '1577104243796738158', '1566153673657163909', '1566153572687675402'
];
const lasRanks = [
  '1566156247462576179', // Clinical Team Manager
  '1577093324291047455', '1566156237870211122', '1566156228235755551',
  '1577093322814521444', '1577093321363300393', '1577093319723581651',
  '1577093317001347203', '1577093315822620722', '1577093314715451583',
  '1577093313549439046', '1577093312114991207', '1577093311343231166',
  '1577093309178970232', '1577093308126077050', '1577093306507337871',
  '1577093305227804793', '1577093304229691544', '1577093302430474410'
];
const lfbRanks = [
  '1566156036128247848', // Sub-Officer
  '1566156002133282816', '1566155992281124954', '1566155981535055882',
  '1566155971372253326', '1566155700059766959', '1566155690320338944', '1566155679947821166'
];

const departments = [
  {id:'met', name:'MET', groups:[
    {id:'met-service', name:'Service-wide roles', roles:['1566133661093601461','1575746546161688647']},
    {id:'erpt', name:'ERPT — Emergency Response Policing Team', ranks:metRanks, members:['1566282682806177856','1566282684437766267'], qualifications:[
      '1572288012165980281', // Blue Light Ticket
      '1566282740066689077', // Standard Response Driver
      '1566282752150736908'  // Taser Qualified
  ]},
  {id:'rtpc', name:'RTPC — Roads & Transport Policing', ranks:metRanks, members:['1566282687428296704','1566282688548315176'], qualifications:[
    '1566282742759686154', // Advanced Driver
    '1566282750116368444', // IPP Driver
    '1576287112985055335', // TPAC Qualified
    '1566282754272919595'  // Collision Investigator
  ]},
  {id:'cid', name:'CID — Criminal Investigation Department', ranks:metRanks, members:['1566282693048672338','1566282694168547450'], qualifications:[
    '1566282755988529152' // Detective Accreditation
  ]},
  {id:'afo', name:'AFO — Authorised Firearms Officers', ranks:metRanks, members:['1566282689554939957','1566282690750320783'], qualifications:[
    '1566282751114477578' // Firearms Ticket
  ]},
  {id:'tsg', name:'TSG — Territorial Support Group', ranks:metRanks, members:['1566282695229706330','1566282696336867418'], qualifications:[
    '1566282757104209931' // Public Order Qualified
  ]},
  {id:'dsu', name:'DSU — Dog Support Unit'},
  {id:'marine', name:'MAR — Marine Policing'},
  {id:'npas', name:'NPAS — National Police Air Service', qualifications:['1571037132481495201']}
  ]},
  {id:'las', name:'LAS', groups:[
    {id:'las-service', name:'Service-wide roles', roles:['1566151585590157564','1575747440512868474'], qualifications:[
      '1566282761868935378' // Clinical Assessment
  ]},
  {id:'las-response', name:'Emergency Ambulance Operations', ranks:lasRanks, members:['1566282704415236136','1566282706407391342'], qualifications:[
    '1566282759419330598' // Emergency Response Driver
  ]},
  {id:'hems', name:'HEMS — Helicopter Emergency Medical Service'},
  {id:'hart', name:'HART — Hazardous Area Response Team', ranks:lasRanks, members:['1572397726887321661','1566282708919787570'], qualifications:[
    '1566282760832679946' // HART Qualified
  ]},
  {id:'critical-care', name:'CC — Critical Care'},
  {id:'jru', name:'JRU — Joint Response Unit'},
  {id:'eoc', name:'EOC — Emergency Operations Centre'}
  ]},
  {id:'lfb', name:'LFB', groups:[
    {id:'lfb-service', name:'Service-wide roles', roles:['1566134026551427152','1575748447020261396']},
    {id:'lfb-response', name:'Fire & Rescue', ranks:lfbRanks, members:['1566282719548149771','1566282724514201617'], qualifications:[
      '1566282763022245928', // Appliance Driver
      '1566282764007899137', // Pump Operator
      '1566282765316399244', // Breathing Apparatus
      '1566156180508639272'  // Driver / Pump Operator
  ]},
  {id:'fru', name:'FRU — Fire Rescue Unit'},
  {id:'usar', name:'USAR — Urban Search & Rescue'},
  {id:'hazmat', name:'HAZ — Hazardous Materials'},
  {id:'water-rescue', name:'WR — Water Rescue', ranks:lfbRanks, members:['1566282732596891668','1566282733976559798'], qualifications:[
    '1566282766574813305' // Water Rescue Qualified
  ]},
  {id:'fire-control', name:'FC — Fire Control'}
  ]},
  {id:'highways', name:'Highways', groups:[
    {id:'highways-service', name:'Service-wide roles', roles:['1577147420394135562','1577147274004275333']}
  ]},
  {id:'civilian', name:'Civilian', groups:[
    {id:'civilian-service', name:'Community roles', roles:['1566156728893177918']}
  ]},
  {id:'btp', name:'BTP', groups:[{id:'btp-service', name:'Service-wide roles', roles:['1572442234832293969']}]},
  {id:'rnli', name:'RNLI', groups:[{id:'rnli-service', name:'Service-wide roles', roles:['1570254376445018204']}]}
];

const serviceLeads = {
  met:['1566153572687675402','1566153673657163909','1566282678821589113'],
  las:['1566156216265211914','1577104199223746682','1577093302430474410'],
  lfb:['1566155679947821166','1566155690320338944','1577109079233532085'],
  highways:['1577147280333603017','1577147293201735730','1577147302131273944']
};
const serviceApplicationCommand = {
  met:new Set(['1581035127784349737','1577104237681315920','1577104226155495504','1577104231658299468',...serviceLeads.met]),
  las:new Set(['1577104207671197786','1577104217733210347']),
  lfb:new Set(['1577109096484700281']),
  civilian:new Set(['1578626404994519210','1578626410891972774','1578626410392588318'])
};
const metApplicationCommand = serviceApplicationCommand.met;
const globalApplicationRoles = new Set(['1577109079233532085','1577109088033050717',
  ...serviceLeads.las,...serviceLeads.lfb,...serviceLeads.highways]);
const serviceByRole = new Map(Object.entries(serviceRoles).flatMap(([service,ids]) => ids.map(id => [id,service])));
const extraDivisionMembers = {
  dsu:['1566282697356091542','1566282698522361916'], marine:['1566282701185482823','1566282702553096372'],
  'critical-care':['1572397689046433847','1566282714166857869'], jru:['1572397655970160670','1566282716159283441'],
  eoc:['1572397622604599306','1566282718243856484'], fru:['1566282725269307395','1566282726842171402'],
  usar:['1566282728020770908','1566282728905641994'], hazmat:['1566282730033913866','1566282730956791963'],
  'fire-control':['1566282737810407504','1566282739215372478']
};
const applicationNames = {
  met:'Metropolitan Police Service', las:'London Ambulance Service', lfb:'London Fire Brigade',
  highways:'Highways', civilian:'Civilian Operations', btp:'British Transport Police (BTP)',
  rnli:'Royal National Lifeboat Institution (RNLI)'
};
const divisionApplicationRanks = {met:metRanks.slice(1),las:lasRanks.slice(1),lfb:lfbRanks.slice(1)};
export const applicationTargets = departments.flatMap(({id,groups}) => [
  {id,department:id,name:applicationNames[id]},
  ...groups.slice(1).map(group => ({id:group.id,department:id,name:group.name,
    members:group.members || extraDivisionMembers[group.id] || []}))
]);

export function canManageApplication(auth,target) {
  const roles = new Set(auth.member.roles);
  if (auth.leadership || [...roles].some(id => globalApplicationRoles.has(id))) return true;
  if ([...roles].some(id => serviceApplicationCommand[target.department]?.has(id))) return true;
  if (target.id === 'hems' && ['1572408508006268928','1576670226278260867'].some(id => roles.has(id))) return true;
  if (roles.has(target.members?.at(-1))) return true;
  return target.members?.some(id => roles.has(id))
    && divisionApplicationRanks[target.department]?.some(id => roles.has(id));
}

const otherRoles = {id:'other-roles', name:'Other approved roles'};
const divisions = departments.flatMap(department => department.groups);
export const trainingDivisions = applicationTargets.filter(target =>
  divisions.some(group => group.id === target.id && group.qualifications?.length && group.ranks?.length));

export function canReviewTraining(auth, id) {
  const target = trainingDivisions.find(item => item.id === id);
  const group = divisions.find(item => item.id === id);
  if (!target || !group) return false;
  const roles = new Set(auth.member.roles);
  return auth.leadership || serviceLeads[target.department]?.some(role => roles.has(role))
    || (group.ranks.some(role => roles.has(role)) && group.members.some(role => roles.has(role)));
}

export function heldQualifications(roles) {
  const known = new Set(divisions.flatMap(division => division.qualifications || []));
  return roles.filter(role => known.has(role.id));
}

export function memberDevelopment(auth, roles) {
  const held = new Set(auth.member.roles);
  const roleNames = new Map(roles.map(role=>[role.id,role.name]));
  const memberships = [];
  const trainingPlan = [];
  const leadScopes = [];
  for (const department of departments) {
    const primary = applicationTargets.find(target=>target.id===department.id);
    const serviceLead = auth.leadership || serviceLeads[department.id]?.some(id=>held.has(id))
      || (department.id === 'met' && [...held].some(id=>metApplicationCommand.has(id)))
      || (department.id === 'lfb' && held.has('1577109088033050717'));
    if (serviceLead) leadScopes.push({id:primary.id,department:primary.id,name:primary.name});
    let divisionsJoined = 0;
    for (const group of department.groups.slice(1)) {
      const target = applicationTargets.find(item=>item.id===group.id);
      const membershipRoles = group.id === 'hems'
        ? ['1572408508006268928','1576670226278260867','1576688441121312899','1576688444887797810','1576688444330082466','1576676540392149072','1576688448960729150','1576688449577295943','1576688809272414329','1576688811864498316']
        : target.members;
      const {id,name} = target;
      const entry = {id,department:department.id,name};
      if (membershipRoles.some(role=>held.has(role))) {
        memberships.push(entry);
        divisionsJoined += 1;
        if (group.qualifications?.length) trainingPlan.push({...entry,qualifications:group.qualifications
          .filter(role=>roleNames.has(role)).map(role=>({name:roleNames.get(role),held:held.has(role)}))});
      }
      const divisionCommand = group.id === 'hems' ? membershipRoles.slice(0,2).some(role=>held.has(role))
        : held.has(target.members.at(-1)) && (canReviewTraining(auth,id) || canManageApplication(auth,target));
      if (serviceLead || divisionCommand) leadScopes.push(entry);
    }
    if (!divisionsJoined && department.groups[0].roles?.some(role=>held.has(role))) {
      memberships.push({id:primary.id,department:primary.id,name:primary.name});
    }
  }
  return {memberships,trainingPlan,leadScopes};
}

export function departmentCommand(id, members, roles) {
  const department = departments.find(item=>item.id===id);
  const ranks = {met:metRanks,las:lasRanks,lfb:lfbRanks}[id];
  const leads = {
    met:['1577104226155495504','1577104231658299468',...serviceLeads.met],
    las:['1577104199223746682','1577104207671197786',...serviceLeads.las],
    lfb:['1577109079233532085','1577109088033050717',...serviceLeads.lfb]
  }[id];
  if (!ranks) return {leads:[],divisions:[]};
  const ranked = [...roles].sort((a,b)=>b.position-a.position);
  const people = members.filter(member=>!member.pending && member.user && !member.user.bot && Array.isArray(member.roles));
  function roster(required, positions, division = false) {
    return people.flatMap(({user,roles:held})=>{
      if (required && !required.some(id=>held.includes(id))) return [];
      if (division && leads.some(id=>held.includes(id))) return [];
      const role = ranked.find(item=>positions.includes(item.id) && held.includes(item.id));
      if (division && !ranks.slice(0,3).includes(role?.id)) return [];
      return role ? [{id:user.id,username:user.username,rank:role.name.split('|').at(-1).trim(),position:role.position}] : [];
    }).sort((a,b)=>b.position-a.position || a.username.localeCompare(b.username));
  }
  return {leads:roster(null,leads),divisions:department.groups.slice(1)
    .filter(group=>group.members || extraDivisionMembers[group.id] || group.id === 'hems')
    .map(group=>({id:group.id,name:group.name,contacts:roster(group.id === 'hems'
      ? ['1572408508006268928','1576670226278260867']
      : [(group.members || extraDivisionMembers[group.id]).at(-1)],ranks,true)}))};
}
const qualificationDivisions = new Map(divisions.flatMap(division =>
  (division.qualifications || []).map(id => [id, division])
));
const leadershipRoleGroups = new Map(divisions.flatMap(division =>
  (division.roles || []).map(id => [id, division])
));
const protectedRoles = new Set([
  ...leadershipRoles,
  ...globalApplicationRoles,
  ...Object.values(serviceApplicationCommand).flatMap(roles=>[...roles])
]);
const divisionAuthority = new Set([
  ...divisions.flatMap(division => [...(division.ranks || []), ...(division.members || [])])
]);

export function roleAccess(auth, role, leadershipAllowlist) {
  if (protectedRoles.has(role.id)) return null;
  const division = qualificationDivisions.get(role.id);
  const service = serviceByRole.get(role.id);
  const serviceLead = serviceLeads[service]?.some(id => auth.member.roles.includes(id));
  if (auth.leadership || serviceLead) {
    if (division) return {division};
    if (service) return {division:leadershipRoleGroups.get(role.id) || departments.find(item => item.id === service).groups[0]};
    if (auth.leadership && leadershipAllowlist.has(role.id) && !divisionAuthority.has(role.id)) {
      return {division:leadershipRoleGroups.get(role.id) || otherRoles};
    }
    return null;
  }
  const roles = new Set(auth.member.roles);
  if (division?.ranks?.some(id => roles.has(id)) && division.members.some(id => roles.has(id))) return {division,scoped:true};
  return null;
}

export function roleDepartments(leadership, manageableRoles) {
  const available = new Set(manageableRoles.map(role => role.groupId));
  const catalog = [...departments];
  if (available.has(otherRoles.id)) catalog.push({id:'other', name:'Other', groups:[otherRoles]});
  return catalog.flatMap(({id, name, groups}) => {
    const visible = leadership ? groups : groups.filter(group => available.has(group.id));
    return visible.length ? [{id, name, groups:visible.map(({id, name}) => ({id, name}))}] : [];
  });
}
