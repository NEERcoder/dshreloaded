import { useState } from "react";
import authorities from "../data/collegeAuthorities.json";
import "./college-logo.css";

export function collegeMarkOwner(slug:string) {
  return (authorities as Record<string,string>)[slug];
}

/** The adjacent college name is the accessible label. Never load a third-party tracker in a search result. */
export default function CollegeLogo({college,size=36}:{college:{name:string;slug:string};size?:number}) {
  const [failed,setFailed]=useState("");
  return <span className="jv-college-logo" aria-hidden="true" title={collegeMarkOwner(college.slug)} style={{width:size,height:size}}>
    {college.slug && college.slug!==failed ?
      <img src={"/college-logos/"+encodeURIComponent(college.slug)+".webp"} alt="" width={size} height={size}
        loading="lazy" decoding="async" onError={()=>setFailed(college.slug)} /> :
      college.name.split(/\s+/).slice(0,2).map(word=>word[0]).join("").toUpperCase()}
  </span>;
}
