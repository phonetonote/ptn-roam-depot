import React from "react";
import ReactDOM from "react-dom";
import { render as renderToast } from "roamjs-components/components/Toast";
import getCurrentUserUid from "roamjs-components/queries/getCurrentUserUid";
import { render as renderOnboardingAlert } from "./components/onboarding-alert";
import { openDashboard, render as renderConnectDialog } from "./components/connect-dialog";
import { pollForKey, startConnect } from "./connect";
import { useDebouncedState } from "./use-debounced-state";
import {
  HASHTAG_KEY,
  PARENT_BLOCK_KEY,
  SCRIPT_ID,
  SETTINGS_CONFIG,
  inputTypes,
  BRING_YOUR_OWN_PTN_KEY,
  DEFAULT_SETTINGS,
  ROOT_ID,
  DASHBOARD_URL,
} from "./constants";
import { fetchNotes } from "./fetch-notes";
import { PTNSettings, RoamExtentionAPI, SingletonProps } from "./types";
import { Intent } from "@blueprintjs/core";

const scriptData = document.getElementById(SCRIPT_ID)?.dataset;
const ptnKeyFromScript = scriptData?.ptn_key || scriptData?.roam_key;

const cleanHashtag = (hashtag: string): string =>
  hashtag.indexOf("#") === 0 ? hashtag.substring(1) : hashtag;

const Singleton = ({ extensionAPI }: SingletonProps) => {
  const [existingPtnKeyFromSettings, existingSettings] = React.useMemo(() => {
    return [extensionAPI.settings.get("ptnKey"), extensionAPI.settings.getAll()];
  }, [extensionAPI.settings]);

  const [ptnKey, setPtnKeyDebounced, setPtnKey] = useDebouncedState<string | undefined>(undefined, 500);
  const [existingPtnKey, setExistingPtnKey] = React.useState<string>();
  const [liveSettings, setLiveSettings] = React.useState<PTNSettings>({
    ...DEFAULT_SETTINGS,
    ...existingSettings,
  } as PTNSettings);

  React.useEffect(() => {
    if (existingPtnKeyFromSettings) {
      setExistingPtnKey(existingPtnKeyFromSettings);
      return;
    }
    if (ptnKeyFromScript) {
      setExistingPtnKey(ptnKeyFromScript);
      return;
    }

    // Aborted on unload, so a pending connect stops polling.
    const unloaded = new AbortController();

    const showOnboarding = () =>
      renderOnboardingAlert({
        onConfirm: connect,
        onCancel: () => {
          renderToast({
            id: BRING_YOUR_OWN_PTN_KEY,
            content: "👍 please add your ptn key in roam's phonetonote extension settings",
            intent: Intent.SUCCESS,
          });
          setExistingPtnKey(BRING_YOUR_OWN_PTN_KEY);
        },
      });

    const connect = async () => {
      let request;
      try {
        request = await startConnect();
      } catch (e) {
        console.log("ptn error", e);
        renderToast({
          id: "PTN_CONNECT_FAILED",
          content: "couldn't reach phonetonote. please try again.",
          intent: Intent.DANGER,
        });
        showOnboarding();
        return;
      }

      const cancelled = new AbortController();
      const stop = () => cancelled.abort();
      unloaded.signal.addEventListener("abort", stop);
      const closeDialog = renderConnectDialog({
        userCode: request.userCode,
        verificationUrl: request.verificationUrl,
        onClose: stop,
      });
      openDashboard(request.verificationUrl);

      const result = await pollForKey(request.deviceCode, {
        interval: request.interval,
        expiresIn: request.expiresIn,
        signal: cancelled.signal,
      });
      unloaded.signal.removeEventListener("abort", stop);
      closeDialog?.();
      if (unloaded.signal.aborted) return;

      if (result.status === "approved") {
        setExistingPtnKey(result.ptnKey);
        renderToast({
          id: "PTN_KEY_CONNECTED",
          content: "🙌 phonetonote is connected. click the ptn dash link in the left sidebar to get started",
          intent: Intent.SUCCESS,
        });
      } else {
        if (result.status === "expired") {
          renderToast({
            id: "PTN_CONNECT_EXPIRED",
            content: "that code expired. please connect again.",
            intent: Intent.WARNING,
          });
        }
        showOnboarding();
      }
    };

    showOnboarding();
    return () => unloaded.abort();
  }, [existingPtnKeyFromSettings]);

  React.useEffect(() => {
    if (!extensionAPI || !existingPtnKey || !setPtnKey || !setPtnKeyDebounced) {
      return;
    } else {
      if (existingPtnKey !== BRING_YOUR_OWN_PTN_KEY) {
        extensionAPI.settings.set("ptnKey", existingPtnKey);
      }
      extensionAPI.settings.panel.create({
        tabTitle: "phonetonote",
        settings: [
          {
            ...SETTINGS_CONFIG["ptnKey"],
            action: {
              type: "input",
              onChange: (event: React.FormEvent<HTMLInputElement>) => {
                setPtnKeyDebounced(event.currentTarget.value);
              },
            },
          },
          {
            ...SETTINGS_CONFIG["showDashLink"],
            action: {
              type: "switch",
              onChange: (event: React.FormEvent<HTMLInputElement>) => {
                const newObj = {
                  ["showDashLink"]: !!event?.currentTarget?.checked,
                };
                setLiveSettings((liveSettings) => ({
                  ...liveSettings,
                  ...newObj,
                }));
              },
            },
          },
          {
            ...SETTINGS_CONFIG["smartblockTemplate"],
            action: {
              type: "input",
              onChange: (event: React.FormEvent<HTMLInputElement>) => {
                const newObj = {
                  smartblockTemplate: event?.currentTarget?.value,
                };
                setLiveSettings((liveSettings) => ({
                  ...liveSettings,
                  ...newObj,
                }));
              },
            },
          },
          {
            ...SETTINGS_CONFIG[HASHTAG_KEY],
            action: {
              type: "input",
              onChange: (event: React.FormEvent<HTMLInputElement>) => {
                const newObj = {
                  [HASHTAG_KEY]: cleanHashtag(event?.currentTarget?.value),
                };
                setLiveSettings((liveSettings) => ({
                  ...liveSettings,
                  ...newObj,
                }));
              },
            },
          },
          {
            ...SETTINGS_CONFIG[PARENT_BLOCK_KEY],
            action: {
              type: "input",
              onChange: (event: React.FormEvent<HTMLInputElement>) => {
                const newObj = {
                  [PARENT_BLOCK_KEY]: event?.currentTarget?.value,
                };
                setLiveSettings((liveSettings) => ({
                  ...liveSettings,
                  ...newObj,
                }));
              },
            },
          },
          ...inputTypes.map((inputType) => {
            const id = `${inputType}Hashtag`;
            return {
              name: `${inputType} hashtag`,
              type: "text",
              description: `hashtag for messages sent via ${inputType}, will over ride global hashtag setting.`,
              id,
              action: {
                type: "input",
                onChange: (event: React.FormEvent<HTMLInputElement>) => {
                  const newObj = { [id]: event?.currentTarget?.value };
                  setLiveSettings((liveSettings) => ({
                    ...liveSettings,
                    ...newObj,
                  }));
                },
              },
            };
          }),
          ...inputTypes.map((inputType) => {
            const id = `${inputType}ParentBlock`;

            return {
              name: `${inputType} parent block`,
              type: "text",
              description: `name of the parent block for messages sent via ${inputType}, will over ride global parent block title setting.`,
              id,
              action: {
                type: "input",
                onChange: (event: React.FormEvent<HTMLInputElement>) => {
                  const newObj = { [id]: event?.currentTarget?.value };
                  setLiveSettings((liveSettings) => ({
                    ...liveSettings,
                    ...newObj,
                  }));
                },
              },
            };
          }),
        ],
      });

      setPtnKey(existingPtnKey);
    }
  }, [extensionAPI, existingPtnKey, setPtnKey, setPtnKeyDebounced]);

  React.useEffect(() => {
    if (ptnKey && liveSettings) {
      const fetchFreshNotes = (e: PointerEvent | undefined) => {
        // e is undefined when being fired from setInterval
        // otherwise it is a pointer event with an HTML target,
        // we fetch notes when the target is the the DAILY NOTES button
        if (!e || (e?.target as HTMLElement)?.innerText?.toUpperCase() === "DAILY NOTES") {
          fetchNotes(ptnKey, getCurrentUserUid(), liveSettings);
        }
      };

      document.addEventListener("click", fetchFreshNotes);
      const intervalId = window.setInterval(fetchFreshNotes, 1000 * 90);
      fetchFreshNotes(undefined);

      return () => {
        document.removeEventListener("click", fetchFreshNotes);
        window.clearInterval(intervalId);
      };
    }
  }, [liveSettings, ptnKey]);

  const noSettings = !Object.keys(liveSettings).includes("showDashLink");
  const dashLinkEnabled = liveSettings?.showDashLink;

  return ptnKey ? (
    noSettings || dashLinkEnabled ? (
      <a href={DASHBOARD_URL} className="log-button" target={"_blank"} rel="noreferrer">
        <span className="bp3-icon bp3-icon-mobile-phone icon"></span>
        ptn dash ↗
      </a>
    ) : null
  ) : null;
};

export default {
  onload: ({ extensionAPI }: RoamExtentionAPI) => {
    const container = document.getElementsByClassName("roam-sidebar-content")[0];
    const ptnRoot = document.createElement("div");
    ptnRoot.id = ROOT_ID;

    const existingButtons = container.getElementsByClassName("log-button");
    const lastExistingButton = existingButtons[existingButtons.length - 1];
    container.insertBefore(ptnRoot, lastExistingButton);

    ReactDOM.render(<Singleton extensionAPI={extensionAPI} />, ptnRoot);
  },
  onunload: () => {
    const ptnRoot = document.getElementById(ROOT_ID);
    if (ptnRoot) {
      ReactDOM.unmountComponentAtNode(ptnRoot);
      ptnRoot.remove();
    }
  },
};
