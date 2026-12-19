import { AnchorButton, Button, Classes, Dialog, Intent, Spinner } from "@blueprintjs/core";
import React from "react";
import createOverlayRender from "roamjs-components/util/createOverlayRender";

type ConnectDialogProps = {
  userCode: string;
  verificationUrl: string;
  isOpen?: boolean;
  // Cancel, Escape and closing from code all come through here.
  onClose?: () => void;
};

// Opened once automatically; a pop-up blocker may stop that, so the dialog also links to it.
export const openDashboard = (verificationUrl: string) => window.open(verificationUrl, "_blank");

const ConnectDialog = ({ userCode, verificationUrl, isOpen = true, onClose }: ConnectDialogProps) => (
  <Dialog
    isOpen={isOpen}
    onClose={onClose}
    title="connect phonetonote"
    icon="mobile-phone"
    canOutsideClickClose={false}
  >
    <div className={Classes.DIALOG_BODY} style={{ textAlign: "center" }}>
      <div
        style={{
          fontFamily: "ui-monospace, monospace",
          fontSize: 40,
          fontWeight: 600,
          letterSpacing: "0.12em",
          margin: "16px 0",
          userSelect: "all",
        }}
      >
        {userCode}
      </div>
      <div style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
        <Spinner size={16} />
        <span>Waiting for approval…</span>
      </div>
    </div>
    <div className={Classes.DIALOG_FOOTER}>
      <div className={Classes.DIALOG_FOOTER_ACTIONS}>
        <Button onClick={onClose} text="Cancel" />
        {/* A real link, not window.open: browsers and Roam's desktop app always let a click on one through. */}
        <AnchorButton
          intent={Intent.PRIMARY}
          icon="share"
          href={verificationUrl}
          target="_blank"
          rel="noopener noreferrer"
          text="Open dashboard"
        />
      </div>
    </div>
  </Dialog>
);

export const render = createOverlayRender<ConnectDialogProps>("ptn-connect", ConnectDialog);

export default ConnectDialog;
