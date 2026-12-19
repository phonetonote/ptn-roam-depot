import { Alert } from "@blueprintjs/core";
import React from "react";
import createOverlayRender from "roamjs-components/util/createOverlayRender";

type OnboardingAlertProps = { onConfirm: () => void; isOpen?: boolean; onClose?: () => void };

const OnboardingAlert = ({ onConfirm, isOpen = true, onClose }: OnboardingAlertProps) => {
  return (
    <>
      <Alert
        cancelButtonText="not now"
        isOpen={isOpen}
        confirmButtonText="connect"
        icon="issue-new"
        intent="primary"
        onCancel={onClose}
        onConfirm={onConfirm}
        onClose={onClose}
      >
        <h3 className="bp4-heading">welcome to phonetonote</h3>
        <p className="bp4-ui-text">connect to your existing account or quickly sign up.</p>
      </Alert>
    </>
  );
};

export const render = createOverlayRender<OnboardingAlertProps>("onboarding-alert", OnboardingAlert);

export default OnboardingAlert;
