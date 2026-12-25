import { List } from "./Student";
import "./assessment.css";
export default function Links({ id }: { id?: string }) {
  return (
    <div className="ax ax-inline">
      <List opportunity={id || ""} />
    </div>
  );
}
