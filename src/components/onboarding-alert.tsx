import { Alert } from "@blueprintjs/core";
import React from "react";
import createOverlayRender from "roamjs-components/util/createOverlayRender";

const OnboardingAlert = ({ onConfirm, onCancel, onClose }: any) => {
  return (
    <>
      <Alert
        cancelButtonText="bring existing ptn key"
        isOpen={true}
        confirmButtonText="connect with the dashboard"
        icon="issue-new"
        intent="primary"
        onCancel={onCancel}
        onConfirm={onConfirm}
        onClose={onClose}
      >
        <h3 className="bp4-heading">welcome to phonetonote</h3>
        <p className="bp4-ui-text">
          connect roam to your phonetonote account on the dashboard. new to phonetonote? you can
          sign up there.
        </p>
      </Alert>
    </>
  );
};

export const render = createOverlayRender<any>("onboarding-alert", OnboardingAlert);

export default OnboardingAlert;
