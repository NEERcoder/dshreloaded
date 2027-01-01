const uuid = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
const keyFor = (path:string) => path==="/events" ? "event" : path==="/pulse" ? "post" : null;

// Keep the current section mounted for Back, filters and scroll restoration.
// History and links keep the real path. Only the section view sees the selector.
export function sectionLocation(path:string,search:string) {
  const [,section,id,...extra]=path.split("/");
  const key=keyFor("/"+section);
  if (!key || !id || extra.length || !uuid.test(id)) return {path,search};
  const params = new URLSearchParams(search.split("#",1)[0]);
  params.set(key,id.toLowerCase());
  return {path:"/"+section,search:"?"+params.toString()};
}

// Old shared links use ?event= and ?post=. Never copy arbitrary query data to metadata.
export function detailPath(path:string,search:string) {
  const key=keyFor(path);
  if (!key) return path;
  const id=new URLSearchParams(search.split("#",1)[0]).get(key)?.trim();
  return id && uuid.test(id) ? path+"/"+id.toLowerCase() : path;
}

export function checkedDetailPath(section:"events"|"pulse", id:string) {
  if (!uuid.test(id)) throw Error("Invalid "+section+" ID");
  return "/"+section+"/"+id.toLowerCase();
}
