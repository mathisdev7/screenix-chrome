import { IconLoader2, IconMovie } from "@tabler/icons-react";
import { useEffect, useState, type FormEvent } from "react";
import { openLicensePricing } from "@/editor/hooks/useLicense";
import { reportFunnelStep } from "@/shared/funnel";
import { startTrial, TRIAL_HAS_LICENSE, TrialStartError } from "@/shared/trial";

const LICENSE_PAGE = "/editor.html?license=1";

type StartState = { status: "idle" } | { status: "starting" } | { status: "failed"; message: string; hasLicense: boolean };

function LicenseKeyLink({ highlighted = false }: { highlighted?: boolean }) {
  return (
    <a href={LICENSE_PAGE} target="_blank" className={highlighted ? "text-[12px] font-medium text-ring hover:text-ring/80" : "text-[12px] text-muted-foreground hover:text-foreground"}>
      Have a license key?
    </a>
  );
}

export function TrialWall() {
  const [email, setEmail] = useState("");
  const [state, setState] = useState<StartState>({ status: "idle" });

  useEffect(() => {
    void reportFunnelStep("extension_trial_wall_shown");
  }, []);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setState({ status: "starting" });
    try {
      await startTrial(email);
    } catch (error) {
      setState({
        status: "failed",
        message: error instanceof Error ? error.message : String(error),
        hasLicense: error instanceof TrialStartError && error.code === TRIAL_HAS_LICENSE,
      });
    }
  };

  return (
    <section className="space-y-3">
      <div className="space-y-1 px-0.5">
        <h1 className="text-[15px] font-semibold">Start your 7-day free trial</h1>
        <p className="text-[12px] leading-snug text-muted-foreground">Every feature. Exports have a small watermark. No card needed.</p>
      </div>
      <form onSubmit={(event) => void submit(event)} className="space-y-2">
        <input
          autoFocus
          required
          type="email"
          autoComplete="email"
          aria-label="Email"
          placeholder="you@example.com"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          className="sidebar-input h-10 w-full px-3 text-[13px] outline-none focus:border-ring"
        />
        <div className="popup-start">
          <button type="submit" disabled={state.status === "starting"} className="popup-start-main justify-center rounded-[9px]!">
            {state.status === "starting" && <IconLoader2 size={14} className="animate-spin" />}
            Start free trial
          </button>
        </div>
      </form>
      <p className="px-0.5 text-[11px] leading-snug text-muted-foreground">
        We never send a code to verify your email. Type it and start recording. We only email you about your trial, and every email has an unsubscribe link.
      </p>
      {state.status === "failed" && <p role="alert" className="px-0.5 text-[11px] text-destructive">{state.message}</p>}
      <div className="px-0.5">
        <LicenseKeyLink highlighted={state.status === "failed" && state.hasLicense} />
      </div>
    </section>
  );
}

export function TrialEnded() {
  useEffect(() => {
    void reportFunnelStep("extension_trial_ended");
  }, []);

  return (
    <section className="space-y-3">
      <div className="space-y-1 px-0.5">
        <h1 className="text-[15px] font-semibold">Your free trial has ended</h1>
        <p className="text-[12px] leading-snug text-muted-foreground">
          Your recordings are still here, and you can export them with a watermark. A license keeps you recording, with no watermark.
        </p>
      </div>
      <div className="popup-start">
        <button type="button" onClick={openLicensePricing} className="popup-start-main justify-center rounded-[9px]!">
          Get a license · $39 once
        </button>
      </div>
      <div className="flex items-center justify-between px-0.5">
        <a href="/editor.html" target="_blank" className="flex items-center gap-1.5 text-[12px] text-muted-foreground hover:text-foreground">
          <IconMovie size={14} stroke={1.8} />
          My recordings
        </a>
        <LicenseKeyLink />
      </div>
    </section>
  );
}
