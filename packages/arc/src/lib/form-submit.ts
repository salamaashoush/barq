import type { AnyFormApi } from "@barqjs/form";

interface SubmitState {
  canSubmit: boolean;
  isSubmitting: boolean;
  isValidating: boolean;
  isFieldsValid: boolean;
  errorMap: Readonly<Record<string, unknown>>;
}

/**
 * Whether a form's submit can be pressed. An error the server put on the
 * form as a whole answers the submission, not the values (a chain refusing a
 * transfer, a service that was down), so it holds nothing back and the same
 * values can go again. An error on a field still waits for an edit.
 */
export function submittable(state: SubmitState): boolean {
  if (state.canSubmit) return true;
  if (state.isSubmitting || state.isValidating || !state.isFieldsValid) return false;
  const { onServer, ...rest } = state.errorMap;
  return onServer !== undefined && Object.values(rest).every((error) => error === undefined);
}

/** Takes the last submission's form-level server error off, as the next submission starts. */
export function retireSubmissionError(form: AnyFormApi): void {
  if (form.state.errorMap.onServer !== undefined) {
    form.setErrorMap({ onServer: undefined } as never);
  }
}
