import { Component, type ReactNode } from "react";

type Props = {
  area: "page" | "assessment updates" | "registration responses";
  children: ReactNode;
};
type State = { failed: boolean; reload: boolean };

// Keep the surrounding navigation, check-in controls and dashboard usable.
// React.lazy caches a failed dynamic import, so a remount alone cannot retry it.
export default class SectionBoundary extends Component<Props, State> {
  state: State = {failed:false, reload:false};

  static getDerivedStateFromError(error: unknown): State {
    const message = error instanceof Error ? error.message : "";
    const reload = /dynamically imported module|module script|importing a module|loading chunk|preload css/i.test(message);
    return {failed:true, reload};
  }

  componentDidCatch() {
    // Keep thrown text, stack, URL, account IDs and form contents out of reports.
    console.error(JSON.stringify({event:"ui_render_failed", area:this.props.area,
      kind:this.state.reload ? "asset" : "render"}));
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <section className="mx-auto my-4 max-w-xl rounded-xl bg-white p-5 text-base text-slate-900" role="alert">
        <h2 className="font-bold">We couldn’t load {this.props.area==="page" ? "this page" : this.props.area}.</h2>
        <p className="mt-1">{this.state.reload
          ? "Check your connection. Reloading can clear unsaved changes."
          : "Try again. If this keeps happening, reload the page."}</p>
        <div className="mt-3 flex flex-wrap items-center gap-4">
          {!this.state.reload && <button type="button" className="btn-primary min-h-11"
            onClick={()=>this.setState({failed:false, reload:false})}>Try again</button>}
          <button type="button" className="min-h-11 font-semibold underline"
            onClick={()=>window.location.reload()}>Reload page</button>
          {this.props.area==="page" && <a href="/" className="inline-flex min-h-11 items-center underline">Home</a>}
        </div>
      </section>
    );
  }
}
