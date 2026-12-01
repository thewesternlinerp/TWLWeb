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

const divisions = [
  {name:'ERPT', ranks:metRanks, members:['1566282682806177856','1566282684437766267'], qualifications:[
    '1572288012165980281', // Blue Light Ticket
    '1566282740066689077', // Standard Response Driver
    '1566282752150736908'  // Taser Qualified
  ]},
  {name:'RTPC', ranks:metRanks, members:['1566282687428296704','1566282688548315176'], qualifications:[
    '1566282742759686154', // Advanced Driver
    '1566282750116368444', // IPP Driver
    '1576287112985055335', // TPAC Qualified
    '1566282754272919595'  // Collision Investigator
  ]},
  {name:'CID', ranks:metRanks, members:['1566282693048672338','1566282694168547450'], qualifications:[
    '1566282755988529152' // Detective Accreditation
  ]},
  {name:'AFO', ranks:metRanks, members:['1566282689554939957','1566282690750320783'], qualifications:[
    '1566282751114477578' // Firearms Ticket
  ]},
  {name:'TSG', ranks:metRanks, members:['1566282695229706330','1566282696336867418'], qualifications:[
    '1566282757104209931' // Public Order Qualified
  ]},
  {name:'LAS Emergency Ambulance Operations', ranks:lasRanks, members:['1566282704415236136','1566282706407391342'], qualifications:[
    '1566282759419330598' // Emergency Response Driver
  ]},
  {name:'HART', ranks:lasRanks, members:['1572397726887321661','1566282708919787570'], qualifications:[
    '1566282760832679946' // HART Qualified
  ]},
  {name:'LFB Fire & Rescue', ranks:lfbRanks, members:['1566282719548149771','1566282724514201617'], qualifications:[
    '1566282763022245928', // Appliance Driver
    '1566282764007899137', // Pump Operator
    '1566282765316399244', // Breathing Apparatus
    '1566156180508639272'  // Driver / Pump Operator
  ]},
  {name:'LFB Water Rescue', ranks:lfbRanks, members:['1566282732596891668','1566282733976559798'], qualifications:[
    '1566282766574813305' // Water Rescue Qualified
  ]}
];

const qualificationDivisions = new Map(divisions.flatMap(division =>
  division.qualifications.map(id => [id, division])
));
const leadershipQualifications = new Set([
  '1566282761868935378', // LAS Clinical Assessment
  '1571037132481495201'  // NPAS Qualified
]);
const protectedRoles = new Set([
  ...leadershipRoles,
  ...divisions.flatMap(division => [...division.ranks, ...division.members])
]);

export function roleAccess(auth, role, leadershipAllowlist) {
  if (protectedRoles.has(role.id)) return null;
  const division = qualificationDivisions.get(role.id);
  if (auth.leadership) {
    if (division || leadershipQualifications.has(role.id) || leadershipAllowlist.has(role.id)) return {division};
    return null;
  }
  const roles = new Set(auth.member.roles);
  if (division?.ranks.some(id => roles.has(id)) && division.members.some(id => roles.has(id))) return {division};
  return null;
}
