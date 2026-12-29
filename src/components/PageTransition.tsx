import type {ReactNode} from "react";
export default function PageTransition({children,variant}:{children:ReactNode;variant?:"page"|"section"}){
 return <div className={"page-transition page-idle "+(variant==="section"?"section-swap":"")}>{children}</div>;
}
