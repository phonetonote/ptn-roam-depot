import { Button, Classes, Dialog, Intent, Spinner } from "@blueprintjs/core";
import React from "react";
import createOverlayRender from "roamjs-components/util/createOverlayRender";

type ConnectDialogProps = {
  userCode: string;
  verificationUrl: string;
  isOpen?: boolean;
  // Cancel, Escape and closing from code all come through here.
  onClose?: () => void;
};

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
        <Button
          intent={Intent.PRIMARY}
          icon="share"
          onClick={() => openDashboard(verificationUrl)}
          text="Open dashboard"
        />
      </div>
    </div>
  </Dialog>
);

export const render = createOverlayRender<ConnectDialogProps>("ptn-connect", ConnectDialog);

export default ConnectDialog;
