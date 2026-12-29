import {useState,useEffect} from "react";
import {useAuth} from "../context/AuthContext";
import {getMyCompetitionRegistrations} from "../lib/dataAccess";
import type {Progress} from "../lib/competitionProgress";

export function useCompetitionProgress(categoriesKey: string) {
  const {user} = useAuth();
  const [progress, setProgress] = useState<Record<string,Progress>>({});
  useEffect(() => {
    let current = true;
    setProgress({});
    if (!user || !categoriesKey.split("|").includes("competition")) return;
    const refresh = async () => {
      if (document.hidden) return;
      const result = await getMyCompetitionRegistrations();
      if (current && !result.error) setProgress(Object.fromEntries(
        result.data.map(r=>[r.competitionId,r.progress])
      ));
    };
    void refresh();
    const timer=window.setInterval(refresh,25000);
    window.addEventListener("entry-change",refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => {current=false;clearInterval(timer);window.removeEventListener("entry-change",refresh);document.removeEventListener("visibilitychange",refresh);};
  },[categoriesKey,user?.id]);
  return progress;
}
