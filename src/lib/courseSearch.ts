// Student-entered programme names, not a claim that any one campus offers them.
const catalogue = new Map<string, string>();
function add(label: string, aliases = "") {
  catalogue.set(label,aliases);
}
function group(prefix: string, subjects: string, aliases: string) {
  for (const subject of subjects.split("|")) add(prefix + " " + subject, aliases);
}

for (const [degree,aliases] of Object.entries({
  "B.A.":"bachelor of arts", "B.Sc.":"bachelor of science", "B.Com.":"bachelor of commerce",
  "B.Com. (Hons.)":"bcom hons honours bachelor of commerce honours", "B.A. Programme":"ba program",
  "B.Sc. Programme":"bsc program", "BBA":"bachelor of business administration", "BMS":"bachelor of management studies",
  "BCA":"bachelor of computer applications", "MCA":"master of computer applications",
  "B.Tech":"bachelor of technology engineering", "B.E.":"bachelor of engineering",
  "MBA":"master of business administration", "B.Arch":"bachelor of architecture",
  "M.Arch":"master of architecture","B.Plan":"town planning","M.Plan":"urban planning",
  "MBBS":"bachelor of medicine surgery","BDS":"dentistry dental","BAMS":"ayurveda","BHMS":"homeopathy homoeopathy",
  "BNYS":"naturopathy yoga","BUMS":"unani","BSMS":"siddha","BPT":"physiotherapy","MPT":"physiotherapy",
  "BOT":"occupational therapy","B.Pharm":"pharmacy","M.Pharm":"pharmacy","Pharm.D":"pharmacy doctor",
  "D.Pharm":"diploma pharmacy","BVSc & AH":"veterinary animal husbandry","BMLT":"medical lab technology",
  "LL.B.":"bachelor of law","LL.M.":"master of laws","B.A. LL.B.":"ballb law integrated","BBA LL.B.":"bb allb law integrated",
  "B.Com. LL.B.":"bcomllb integrated law","B.Sc. LL.B.":"bscllb integrated law",
  "B.Ed.":"education teaching","M.Ed.":"education teaching","B.El.Ed.":"elementary education","D.El.Ed.":"elementary education diploma",
  "B.P.Ed.":"physical education","B.A. B.Ed.":"integrated teaching","B.Sc. B.Ed.":"integrated teaching",
  "BFA":"fine arts","MFA":"fine arts","B.Des":"bachelor of design","M.Des":"master of design",
  "BHM":"hotel management","BHMCT":"hotel management catering technology","BTTM":"travel tourism management",
  "BJMC":"journalism mass communication","BAJMC":"journalism mass communication","MJMC":"journalism mass communication",
  "BSW":"social work","MSW":"social work","B.L.I.Sc.":"library information science",
  "M.Com.":"master of commerce","M.A.":"master of arts","M.Sc.":"master of science","M.Tech":"master of technology",
  "CA":"chartered accountancy chartered accountant","CS":"company secretary","CMA":"cost management accountant",
  "CFA":"chartered financial analyst","ACCA":"accounting","PGDM":"post graduate diploma management",
  "PGDCA":"post graduate diploma computer applications","B.Voc":"vocational studies","Ph.D.":"doctorate research",
  "GNM":"general nursing midwifery","ANM":"auxiliary nursing midwifery","MPH":"public health",
  "MD":"doctor of medicine","MS":"master of surgery","MDS":"dental surgery",
  "B.Tech + M.Tech":"dual degree engineering","BBA + MBA":"integrated management ipm","Integrated M.Sc.":"integrated science","BS + MS":"dual degree science iiser"
})) add(degree,aliases);

const arts = "Economics|English|Political Science|Psychology|History|Sociology|Geography|Philosophy|Applied Psychology|Journalism|Journalism and Mass Communication|Hindi|Sanskrit|Urdu|Punjabi|Bengali|Tamil|Kannada|Marathi|Telugu|Odia|Gujarati|Assamese|Malayalam|French|German|Spanish|Arabic|Persian|Chinese|Japanese|Linguistics|Music|Education|Public Administration|Social Work|International Relations|Humanities|Anthropology|Business Economics|Multimedia|Film Studies|Fine Arts|Performing Arts|Legal Studies|Gender Studies|Development Studies|Defence Studies|Tourism|Mathematics|Management Studies|Communication Studies|Rural Development|Criminology";
const science = "Physics|Chemistry|Mathematics|Botany|Zoology|Computer Science|Statistics|Life Sciences|Physical Science|Physical Science with Chemistry|Physical Science with Computer Science|Biochemistry|Biotechnology|Biomedical Science|Microbiology|Electronics|Environmental Science|Geology|Data Science|Artificial Intelligence|Information Technology|Cyber Security|Food Technology|Home Science|Agriculture|Forestry|Horticulture|Dairy Technology|Fisheries|Nutrition and Dietetics|Nursing|Medical Laboratory Technology|Optometry|Forensic Science|Radiology|Anaesthesia Technology|Operation Theatre Technology|Medical Imaging Technology|Physiology|Genetics|Bioinformatics|Psychology|Economics|Sports Science|Hospitality and Hotel Administration|Hotel Management|Fashion Design|Animation|Multimedia|Interior Design|Aviation|Nautical Science|Geography|Anthropology|Applied Mathematics|Applied Physics|Applied Chemistry|Polymer Science|Instrumentation|Industrial Chemistry|Astronomy|Environmental Studies|Neuroscience|Actuarial Science|Molecular Biology|Materials Science|Oceanography|Yoga|Health Sciences|Physical Education|Mathematical Sciences";
const engineering = "Computer Science and Engineering|Information Technology|Electronics and Communication Engineering|Mechanical Engineering|Electrical Engineering|Civil Engineering|Electrical and Electronics Engineering|Artificial Intelligence and Machine Learning|Artificial Intelligence and Data Science|Computer Science|Computer Engineering|Computer Science and Engineering (AI and ML)|Computer Science and Engineering (Data Science)|Computer Science and Engineering (Cyber Security)|Computer Science and Business Systems|Computer Science and Design|Data Science|Cyber Security|Mathematics and Computing|Electronics and Instrumentation Engineering|Chemical Engineering|Biotechnology|Aerospace Engineering|Aeronautical Engineering|Automobile Engineering|Mechatronics|Robotics and Automation|Biomedical Engineering|Engineering Physics|Agricultural Engineering|Food Technology|Environmental Engineering|Marine Engineering|Mining Engineering|Petroleum Engineering|Metallurgical Engineering|Materials Science and Engineering|Production Engineering|Industrial Engineering|Textile Technology|Instrumentation and Control Engineering|Software Engineering|Internet of Things|VLSI Design|Structural Engineering|Cloud Computing|Electronics and Computer Engineering|Agricultural Technology|Nanotechnology|Energy Engineering|Transportation Engineering|Print Technology|Electronics and Telecommunication Engineering|Manufacturing Engineering";
const business = "Finance|Marketing|Human Resource Management|Business Analytics|International Business|Entrepreneurship|Operations Management|Digital Marketing|Logistics and Supply Chain Management|Banking and Insurance|Retail Management|Hospital Management|Healthcare Management|Tourism and Travel Management|Aviation Management|Business Administration|Information Technology|Sports Management|Financial Markets|Financial Investment Analysis|FinTech|Accounting and Finance|E-Commerce|Business Economics|Agribusiness|Hospitality Management|Business Management";
for(const degree of ["B.A.","B.A. (Hons.)","M.A."]) group(degree,arts,degree.startsWith("B")?"bachelor arts":"master arts");
for(const degree of ["B.Sc.","B.Sc. (Hons.)","M.Sc."]) group(degree,science,degree.startsWith("B")?"bachelor science":"master science");
for(const degree of ["B.Tech","B.E.","M.Tech","Diploma in"]) group(degree,engineering,"engineering");
for(const degree of ["MBA","BBA","PGDM"]) group(degree,business,"management");
group("B.Com.","Accounting and Finance|Banking and Insurance|Taxation|Computer Applications|Corporate Secretaryship|Financial Markets|Business Analytics|Professional|General|E-Commerce|International Business","commerce");
for(const degree of ["B.Des","M.Des"]) group(degree,"Fashion Design|Communication Design|Interaction Design|Product Design|Textile Design|Graphic Design|Interior Design|Industrial Design|UI/UX Design|Animation|Visual Communication|Fashion Communication|Accessory Design","design");
group("ITI","Electrician|Fitter|Welder|Computer Operator and Programming Assistant|Mechanic|Draughtsman|Turner|Machinist|Plumber|Refrigeration and Air Conditioning","industrial training");
group("Diploma in","Pharmacy|Hotel Management|Fashion Design|Interior Design|Graphic Design|Computer Applications|Journalism|Event Management|Medical Laboratory Technology|Animation|Early Childhood Education|Digital Marketing|Business Management|Nursing|Paramedical Science|Radiography|Web Development","diploma");
group("Ph.D. in",arts+"|"+science+"|"+engineering+"|Management|Commerce|Law|Education","doctorate research");
group("MD","General Medicine|Paediatrics|Pathology|Radiodiagnosis|Dermatology|Psychiatry|Community Medicine|Anaesthesiology|Anatomy|Pharmacology|Physiology|Microbiology|Biochemistry","medicine");
group("MS","General Surgery|Orthopaedics|Ophthalmology|Obstetrics and Gynaecology|ENT","surgery");

const fold = (value:string) => value.toLowerCase().replace(/honou?rs?/g,"hons").replace(/\bmaths\b/g,"mathematics")
  .replace(/\bpol sci\b/g,"political science").replace(/\beco\b/g,"economics").replace(/\bcomp sci\b/g,"computer science")
  .replace(/\bbachelor of (technology|arts|science|commerce|engineering|business administration|computer applications)\b/g,
    m=>({"bachelor of technology":"btech","bachelor of arts":"ba","bachelor of science":"bsc","bachelor of commerce":"bcom","bachelor of engineering":"be","bachelor of business administration":"bba","bachelor of computer applications":"bca"} as Record<string,string>)[m])
  .replace(/[^a-z0-9\p{L}]/gu," ").replace(/\s+/g," ").trim();
const compact = (s:string) => fold(s).replace(/ /g,"");
function index(label:string,extra="") {
  const text=fold(label.replace(/\./g,""));
  const subject=text.replace(/^(?:ba|bsc|ma|msc|btech|be|mtech|mba|bba|diploma in|phd in|pgdm|bcom|bdes|mdes) (?:hons )?/,"");
  const short=subject.split(" ").filter(w=>w!=="and").map(w=>w[0]).join("");
  const terms=[...text.split(" "),short, ...fold(extra).split(" ")];
  if(subject.startsWith("computer science")) terms.push("cs");
  if(subject.startsWith("computer science and engineering")) terms.push("cse");
  if(subject.includes("artificial intelligence")) terms.push("ai");
  if(subject.includes("machine learning")) terms.push("ml","aiml");
  if(subject.includes("data science")) terms.push("ds");
  if(subject==="human resource management") terms.push("hr");
  return {label,text,subject,terms,key:compact(label)};
}
const entries=Array.from(catalogue,([label,extra])=>index(label,extra));
export const courseCount=entries.length;

export function suggestCourses(value:string, campus:string[]=[], limit=6) {
  const q=fold(value.replace(/\./g,"").replace(/\b([bBmM])\s+(tech|com|sc|a|e|ca|ba)\b/gi,"$1$2"));
  const squeezed=q.replace(/ /g,"");
  const local=campus.filter(label=>typeof label==="string" && label.length<=180 && label.trim()).map(label=>index(label));
  const choices=local.concat(entries);
  if (!q) return Array.from(new Set([...local.map(item=>item.label),"B.A.","B.Sc.","B.Com. (Hons.)","B.Tech","BBA","BCA"])).slice(0,limit);
  const seen=new Set<string>();
  const words=q.split(" ");
  const results:{label:string;score:number}[]=[];
  for(const item of choices) {
    if(seen.has(item.key))continue;
    seen.add(item.key);
    const exact=item.key===squeezed;
    const starts=item.key.startsWith(squeezed);
    if(q && !starts && !words.every(word=>item.terms.some(term=>term.startsWith(word)) || item.key.includes(word)))continue;
    const score=(exact?2000:starts?500:item.subject===q?440:item.subject.startsWith(q)?330:0)
      +(item.subject==="computer science and engineering" && words.includes("cse") ? 90 : 0)
      +words.filter(word=>item.terms.includes(word)).length*85
      +(local.includes(item)?25:0) -item.label.length/9 - (/^(Ph\.D|Diploma)/.test(item.label)?60:0);
    results.push({label:item.label,score});
  }
  return results.sort((a,b)=>b.score-a.score).slice(0,limit).map(i=>i.label);
}
