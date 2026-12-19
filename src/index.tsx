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
  SETTINGS_CONFIG,
  inputTypes,
  DEFAULT_SETTINGS,
  ROOT_ID,
  DASHBOARD_URL,
} from "./constants";
import { fetchNotes } from "./fetch-notes";
import { PTNSettings, SingletonProps } from "./types";
import { Intent } from "@blueprintjs/core";

const cleanHashtag = (hashtag: string): string =>
  hashtag.indexOf("#") === 0 ? hashtag.substring(1) : hashtag;

const Singleton = ({ extensionAPI }: SingletonProps) => {
  // Roam saves the settings panel's fields itself; this mirrors the key and the rest.
  const [ptnKey, setPtnKeyDebounced, setPtnKey] = useDebouncedState<string | undefined>(
    extensionAPI.settings.get("ptnKey") || undefined,
    500
  );
  const [liveSettings, setLiveSettings] = React.useState<PTNSettings>(
    () => ({ ...DEFAULT_SETTINGS, ...extensionAPI.settings.getAll() }) as PTNSettings
  );

  React.useEffect(() => {
    if (extensionAPI.settings.get("ptnKey")) return;

    // Aborted on unload, so a pending connect stops polling.
    const unloaded = new AbortController();

    const showOnboarding = () => renderOnboardingAlert({ onConfirm: connect });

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
        extensionAPI.settings.set("ptnKey", result.ptnKey);
        setPtnKey(result.ptnKey);
        renderToast({
          id: "PTN_KEY_CONNECTED",
          content: "🙌 phonetonote is connected",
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
  }, [extensionAPI, setPtnKey]);

  React.useEffect(() => {
    extensionAPI.settings.panel.create({
      tabTitle: "phonetonote",
      settings: [
        {
          ...SETTINGS_CONFIG["ptnKey"],
          action: {
            type: "input",
            onChange: (event: React.FormEvent<HTMLInputElement>) => {
              setPtnKeyDebounced(event.currentTarget.value.trim() || undefined);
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
  }, [extensionAPI, setPtnKeyDebounced]);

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

  return ptnKey && liveSettings.showDashLink ? (
    <a href={DASHBOARD_URL} className="log-button" target={"_blank"} rel="noreferrer">
      <span className="bp3-icon bp3-icon-mobile-phone icon"></span>
      ptn dash ↗
    </a>
  ) : null;
};

export default {
  onload: ({ extensionAPI }: SingletonProps) => {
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
