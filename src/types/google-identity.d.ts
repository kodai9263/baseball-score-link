type GoogleCredentialResponse = {
  credential?: string;
};

type GoogleButtonConfiguration = {
  type: "standard";
  shape: "rectangular";
  theme: "outline";
  text: "continue_with";
  size: "large";
  width: number;
  logo_alignment: "left";
};

declare const google: {
  accounts: {
    id: {
      initialize(configuration: {
        client_id: string;
        nonce: string;
        use_fedcm_for_prompt: boolean;
        callback: (response: GoogleCredentialResponse) => void;
      }): void;
      renderButton(element: HTMLElement, configuration: GoogleButtonConfiguration): void;
    };
  };
};
