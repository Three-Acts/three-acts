import { useEffect, useRef, useState } from "react";
import { CheckCircleIcon, DeviceMobileIcon, PencilSimpleIcon } from "@phosphor-icons/react";
import { ApiRequestError } from "@three-acts/sdk";
import {
  choiceQuestionErrors, formsApiPaths, type ChoiceQuestion, type FormDefinition,
  type FormPublicationRequest, type FormPublicationResult
} from "@three-acts/sdk/forms";
import { useCmsConnection } from "../../cms/backend-context";
import { Button, Checkbox, ConfirmDialog, FormField, Input, Modal, Select, Textarea } from "../atoms";

export default function FormBuilder({ id }: { id: string }) {
  const { backend, site, workspace } = useCmsConnection();
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  if (backend.name !== "rest") return null;
  return (
    <>
      <Button onClick={() => setOpen(true)} ref={trigger}>
        <PencilSimpleIcon aria-hidden="true" size={13} /> Edit form
      </Button>
      {open ? <Editor id={id} key={[workspace?.key, site?.slug, id].join("/")} onClose={() => {
        setOpen(false);
        trigger.current?.focus();
      }} /> : null}
    </>
  );
}

function Editor({ id, onClose }: { id: string; onClose: () => void }) {
  const { apiFetch } = useCmsConnection();
  const [base, setBase] = useState<FormDefinition>();
  const [load, setLoad] = useState(0);
  const [failure, setFailure] = useState<string>();
  const [label, setLabel] = useState("");
  const [choices, setChoices] = useState("");
  const [required, setRequired] = useState(false);
  const [validated, setValidated] = useState(false);
  const [review, setReview] = useState(false);
  const [conflict, setConflict] = useState(false);
  const [saving, setSaving] = useState(false);
  const [result, setResult] = useState<FormPublicationResult>();
  const [discard, setDiscard] = useState(false);
  const panel = useRef<HTMLDivElement>(null);
  const question = { label: label.trim(), choices: choices.trim().split("\n").map((choice) => choice.trim()), required };
  const errors = validated ? choiceQuestionErrors(question) : {};
  const dirty = !result && Boolean(label || choices || required);
  const full = base && base.fields.length >= 16;

  useEffect(() => {
    const controller = new AbortController();
    apiFetch<FormDefinition>(formsApiPaths.builder(), { signal: controller.signal }).then((definition) => {
      if (controller.signal.aborted) return;
      if (definition.id !== id) return setFailure("The selected form changed. Reopen Forms to see the current selection.");
      setBase(definition);
    }, () => {
      if (!controller.signal.aborted) setFailure("Couldn’t load the current form. Try again.");
    });
    return () => controller.abort();
  }, [apiFetch, id, load]);

  useEffect(() => {
    if (!dirty) return;
    const protect = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", protect);
    return () => window.removeEventListener("beforeunload", protect);
  }, [dirty]);

  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      panel.current?.querySelector<HTMLElement>('[role="alert"], [data-focus]')?.focus();
    });
    return () => cancelAnimationFrame(frame);
  }, [base, failure, review, result]);

  function preview() {
    setValidated(true);
    const { label, choices } = choiceQuestionErrors(question);
    if (label || choices) panel.current?.querySelector<HTMLElement>(label ? "input" : "textarea")?.focus();
    else setReview(true);
  }

  async function publish() {
    if (!base || saving || !review || conflict || full) return;
    setFailure(undefined);
    setSaving(true);
    const request: FormPublicationRequest = { id: base.id, baseRevision: base.revision, question };
    try {
      setResult(await apiFetch<FormPublicationResult>(formsApiPaths.builder(), { method: "POST", body: JSON.stringify(request) }));
    } catch (error) {
      if (error instanceof ApiRequestError && error.code === "form_changed") {
        setConflict(true);
        setFailure("Someone published another version. Review it with your question before publishing.");
      } else {
        setFailure(error instanceof ApiRequestError && error.kind === "api" ? error.message :
          "Couldn’t confirm publication. Retry to check whether this question is already live.");
      }
    } finally {
      setSaving(false);
    }
  }

  function reload() {
    setFailure(undefined);
    setConflict(false);
    setReview(false);
    setBase(undefined);
    setLoad((value) => value + 1);
  }
  function close() {
    if (saving) return;
    if (dirty) setDiscard(true);
    else onClose();
  }

  const actions = result || full ? <Button onClick={close}>Done</Button>
    : !base ? failure && <Button onClick={reload}>Try again</Button>
    : review ? (
      <>
        <Button disabled={saving} onClick={() => { setReview(false); if (!conflict) setFailure(undefined); }}>Back</Button>
        {conflict ? <Button onClick={reload} variant="primary">Review latest form</Button> : (
          <Button disabled={saving} onClick={() => void publish()} variant="primary">
            {saving ? "Publishing…" : failure ? "Retry publication" : "Publish form"}
          </Button>
        )}
      </>
    ) : <Button onClick={preview} variant="primary"><DeviceMobileIcon aria-hidden="true" size={14} /> Preview</Button>;

  return (
    <Modal bodyClassName="p-4" footer={actions} onClose={close} open title={result ? "Publication" : review ? "Phone preview" : "Edit form"}>
      <div className="wrap-anywhere" ref={panel}>
        {failure ? <p className="mb-3 text-cms-danger" role="alert" tabIndex={-1}>{failure}</p> : null}
        {result ? (
          <div data-focus role="status" tabIndex={-1}>
            <h2 className="flex items-center gap-2 text-ui-lg font-semibold">
              <CheckCircleIcon aria-hidden="true" size={16} />
              {result.alreadyPublished ? "Already published" : "Form published"}
            </h2>
            <p className="mt-2">“{question.label}” was added to {result.current.label} in revision {result.publishedRevision.slice(0, 8)}.</p>
            <p className="mt-1 text-cms-muted">{result.current.revision === result.publishedRevision
              ? "Visitors will see it when they open the form."
              : "A newer revision is live now (" + result.current.revision.slice(0, 8) + ")."}</p>
          </div>
        ) : base ? (
          <>
            <div className="mb-4 flex flex-wrap items-baseline justify-between gap-1">
              <h2 className="text-ui-lg font-semibold">{base.label}</h2>
              <span className="text-cms-muted">{conflict || failure ? "Reviewed" : "Live"} revision <code>{base.revision.slice(0, 8)}</code></span>
            </div>
            {full ? <p data-focus tabIndex={-1}>This form has reached its limit of 16 fields.</p> : null}
            {review && !full ? (
              <>
                <p className="mb-3 leading-5 text-cms-muted" data-focus tabIndex={-1}>
                  Visitors will see this question immediately. <strong className="text-cms-text">You can’t undo publication in this pilot.</strong>
                </p>
                <PhonePreview base={base} question={question} />
                <p className="mt-3 text-center text-cms-subtle">Layout preview only. Answers here won’t be sent.</p>
              </>
            ) : !full || dirty ? (
              <>
                <p className="mb-4 text-cms-muted">{full ? "Copy your draft before closing."
                  : load && dirty ? "Your draft is here. Preview it with the latest questions before publishing."
                  : "Add a dropdown question at the end of the form. Existing submissions won’t change."}</p>
                <FormField error={errors.label} label="Question" required>
                  <Input data-focus onValueChange={setLabel} placeholder="Which service do you need?" required value={label} />
                </FormField>
                <FormField description="One per line, up to 24 choices." error={errors.choices} label="Choices" required>
                  <Textarea className="resize-y" onChange={(event) => setChoices(event.target.value)} required rows={5} value={choices} />
                </FormField>
                <FormField inline label="Require an answer"><Checkbox ariaLabel="Require an answer" checked={required} onChange={setRequired} /></FormField>
              </>
            ) : null}
          </>
        ) : !failure ? <p role="status">Loading form…</p> : null}
      </div>
      <ConfirmDialog
        cancelLabel="Keep editing" confirmLabel="Discard" description="Your question and choices will be lost."
        onConfirm={onClose} onOpenChange={setDiscard} open={discard} title="Discard this draft?"
      />
    </Modal>
  );
}

function PhonePreview({ base, question }: { base: FormDefinition; question: ChoiceQuestion }) {
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [checked, setChecked] = useState<Record<string, boolean>>({});
  const fields: FormDefinition["fields"] = [
    { key: "name", label: "Name", type: "text" },
    { key: "email", label: "Email", type: "email", required: true },
    ...base.fields,
    { key: "added", label: question.label, type: "select", required: question.required,
      options: question.choices.map((label, index) => ({ label, value: String(index) })) }
  ];
  return (
    <div className="mx-auto w-full max-w-[375px] rounded-cms border border-cms-line-strong bg-cms-surface p-4">
      {fields.map((field, index) => (
        <FormField
          className={index === fields.length - 1 ? "border-t border-cms-line pt-3" : undefined}
          description={index === fields.length - 1 ? question.choices.join(" · ") : undefined}
          descriptionBelow
          inline={field.type === "boolean"} key={index} label={field.label} required={field.required}
        >
          {field.type === "select" ? (
            <Select onValueChange={(value) => setAnswers({ ...answers, [index]: value })}
              options={[{ value: "", label: "Choose an option", placeholder: true }, ...field.options]} value={answers[index] ?? ""} />
          ) : field.type === "boolean" ? <Checkbox ariaLabel={field.label} checked={Boolean(checked[field.key])} onChange={(value) => setChecked({ ...checked, [field.key]: value })} />
            : field.type === "textarea" ? <Textarea rows={4} /> : <Input autoComplete="off" type={field.type} />}
        </FormField>
      ))}
    </div>
  );
}
