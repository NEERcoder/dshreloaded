globalThis.fetch = async input => {
  const url = new URL(input.url ?? input);
  if (url.origin !== "https://mock.supabase.co") throw Error("Network disabled");
  const samples = {
    colleges: [{id:"00000000-0000-4000-8000-000000000001",slug:"example-college",name:"Example College",location:"New Delhi",categories:[],updated_at:"2026-12-15T00:00:00Z"}],
    opportunities: [{id:"00000000-0000-4000-8000-000000000002",title:"Sample",category:"competition",organization:"Campus",updated_at:"2026-12-15T00:00:00Z"}]
  };
  return Response.json(samples[url.pathname.split("/").pop()] ?? []);
};
