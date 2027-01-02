// For isolated builds only. Never request data from a project or an external service.
// Run after Vite with the dummy URL, e.g. node -r ./scripts/public-fixtures.cjs scripts/build-public-pages.mjs
const fs=require("node:fs");
const assert=require("node:assert/strict");
const repoColleges=fs.readFileSync("src/data/colleges.ts","utf8");
const initial=JSON.parse(repoColleges.split("CollegeRecord[] = ")[1].split("];")[0]+"]");
const archive=require("../src/data/campusPhotos.json");
const slugs=new Set([...initial.map(c=>c.slug),...Object.keys(archive)]);
const id=n=>"eeeeeeee-1111-4222-8333-"+String(n).padStart(12,"0");
const updated_at="2026-12-15T00:00:00Z";
const colleges=Array.from(slugs,(slug,i)=>{
  const school=initial.find(c=>c.slug===slug);
  return {slug,id:id(1000+i),name:school?.name || "Sample college "+i,
    location:school?.location || "New Delhi",campus:school?.campus,
    categories:school?.academicAreas ?? [],popular_courses:school?.courses ?? [],
    hero_image_url:archive[slug]?.initial,updated_at};
});
const data={
  colleges,
  opportunities:["competition","internship","research","certification"].map((category,i)=>({
    id:id(10+i),category,title:"Sample "+category,organization:"Campus",description:"Students welcome.",updated_at})),
  events:[{id:id(2),title:"Campus festival 2",organizer:"Student Society",city:"City 2",venue:"Campus",
    description:"Workshop and discussion for students.",starts_at:"2099-03-15T09:00:00Z",updated_at}],
  pulse_posts:[{id:id(55),title:"Campus news 55",summary:"Council elections",content:"News & details <sample>.",
    image_url:"https://images.example.test/object/sign/upload?token=private",published_at:updated_at,updated_at}],
  videos:[{title:"Campus tour & interviews",college_id:colleges[0].id}],
  college_reviews:[{college_id:colleges[0].id,review:"Review <sample> & more.",rating:4,created_at:updated_at,updated_at}],
};
globalThis.fetch=async input=>{
  const url=new URL(input.url??input);
  const table=url.pathname.split("/").pop();
  const params=url.searchParams;
  assert.equal(url.origin,"https://mock.supabase.co");
  assert.ok(Object.hasOwn(data,table));
  if(["events","pulse_posts","opportunities"].includes(table))assert.equal(params.get("status"),"eq.published");
  if (table==="events")assert.match(params.get("or"),/ends_at.gt/);
  if (table==="college_reviews")assert.equal(params.get("status"),"eq.approved");
  assert.doesNotMatch(params.get("select"),/\*|questions|answers|token|email|phone|author_user_id/);
  return Response.json(data[table].slice(Number(params.get("offset"))));
};
