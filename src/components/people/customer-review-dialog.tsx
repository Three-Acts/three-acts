import { ClipboardTextIcon, CopyIcon } from "@phosphor-icons/react";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { isCmsError, type CmsPeopleAdapter, type CustomerDataReview, type CustomerReviewQuery } from "../../cms/types";
import { copyText } from "../../lib/copy-text";
import { formatDateTime } from "../../lib/format";
import { Button, DetailList, DetailRow, FormField, Input, Modal, Section, Select, StatusBadge } from "../atoms";
import { canConfirm, decisions, reconcileReview, reviewNote, reviewSummary, type Decision, type ReviewChoices } from "./customer-review";

type Props = {
  initial: CustomerReviewQuery | null;
  onClose: () => void;
  onDenied: () => void;
  read: NonNullable<CmsPeopleAdapter["reviewCustomerData"]>;
  site: string;
};

type Request = { query: CustomerReviewQuery; before?: CustomerDataReview };

const options = [
  { label: "Select an outcome…", value: "", placeholder: true },
  ...Object.entries(decisions).map(([value, label]) => ({ value, label }))
];

function DecisionField({ label, onChange, value }: { label: string; onChange: (value: Decision) => void; value?: Decision }) {
  return (
    <FormField className="mt-3" inline label={label}>
      <Select
        className="w-48"
        onValueChange={(next) => { if (next === "keep" || next === "followUp") onChange(next); }}
        options={options}
        size="sm"
        value={value ?? ""}
      />
    </FormField>
  );
}

type ReviewError = { message: string; action: "lookup" | "retry" };

function reviewError(error: unknown): ReviewError {
  if (isCmsError(error)) {
    switch (error.code) {
      case "validation":
        return { action: "lookup", message: error.message };
      case "not_found":
        return { action: "lookup", message: "No customer profile matches this email on this site. Check the address." };
      case "conflict":
        return { action: "lookup", message: "The customer and login no longer match. Check the account in People." };
    }
  }
  return { action: "retry", message: "Couldn’t check the records. Try again when your connection is back." };
}

export function CustomerReviewDialog({ initial, onClose, onDenied, read, site }: Props) {
  const [email, setEmail] = useState(initial?.email ?? "");
  const [request, setRequest] = useState<Request | null>(initial && { query: initial });
  const [review, setReview] = useState<CustomerDataReview | null>(null);
  const [choices, setChoices] = useState<ReviewChoices>({});
  const [changed, setChanged] = useState("");
  const [checked, setChecked] = useState("");
  const [error, setError] = useState<ReviewError | null>(null);
  const [copyStatus, setCopyStatus] = useState("");
  const heading = useRef<HTMLHeadingElement>(null);
  const lookup = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (!request) return;
    let cancelled = false;
    read(request.query).then((next) => {
      if (cancelled) return;
      if (request.before) {
        const result = reconcileReview(request.before, next, choices);
        setChoices(result.choices);
        setChanged(result.changed);
        if (!result.changed) setChecked(formatDateTime(new Date().toISOString()));
      }
      setReview(next);
      setRequest(null);
    }, (cause: unknown) => {
      if (cancelled) return;
      if (isCmsError(cause) && (cause.code === "unauthorized" || cause.code === "forbidden")) {
        onDenied();
        return;
      }
      const issue = reviewError(cause);
      setError(issue);
      if (issue.action !== "retry") {
        setReview(null);
        setChoices({});
        setChanged("");
        setRequest(null);
      }
    });
    return () => { cancelled = true; };
  }, [read, request, choices, onDenied]);

  useLayoutEffect(() => {
    // Move focus as the previous step unmounts, before the dialog restores lost
    // focus to the popup. On first open the portal may mount a frame later.
    const target = () => lookup.current?.querySelector("input") ?? heading.current;
    const current = target();
    if (current) {
      current.focus();
      return;
    }
    const frame = requestAnimationFrame(() => target()?.focus());
    return () => cancelAnimationFrame(frame);
  }, [request, checked, error]);

  const close = <Button onClick={onClose}>Close</Button>;
  if (request) {
    return (
      <Modal
        footer={<>{close}{error ? <Button onClick={() => { setError(null); setRequest({ ...request }); }} variant="primary">Try again</Button> : null}</>}
        onClose={onClose}
        open
        title="Review customer data"
      >
        <h3 className="m-0 text-ui font-medium outline-none" ref={heading} tabIndex={-1}>
          <span role={error ? "alert" : "status"}>{error?.message || (request.before ? "Checking for changes…" : "Checking retained records…")}</span>
        </h3>
      </Modal>
    );
  }

  if (!review) {
    return (
      <Modal
        footer={<>{close}<Button form="customer-review" type="submit" variant="primary">Find customer</Button></>}
        onClose={onClose}
        open
        title="Review customer data"
      >
        <form id="customer-review" onSubmit={(event) => {
          event.preventDefault();
          setError(null);
          setRequest({ query: { email: email.trim() } });
        }} ref={lookup}>
          <FormField
            description={`Use the full address on ${site}. You can review a profile even after deleting its login.`}
            error={error?.message}
            label="Customer email"
          >
            <Input autoComplete="off" maxLength={320} onChange={(event) => { setEmail(event.target.value); setError(null); }} required type="email" value={email} />
          </FormField>
        </form>
      </Modal>
    );
  }

  const { submissions, orders } = review;
  const { title, rows } = reviewSummary(review, choices);
  const copy = async () => {
    const copied = await copyText(reviewNote(review, choices, site, checked));
    setCopyStatus(copied ? "Summary copied without contact details." : "Couldn’t copy. Select the summary to copy it manually.");
  };
  const footer = checked ? (
    <>
      <Button onClick={() => { setChecked(""); setCopyStatus(""); }}>Edit decisions</Button>
      <Button onClick={onClose}>Done</Button>
      <Button onClick={() => void copy()} variant="primary"><CopyIcon aria-hidden="true" size={13} />Copy summary</Button>
    </>
  ) : (
    <>
      {close}
      <Button
        disabled={!canConfirm(review, choices)}
        onClick={() => setRequest({ query: { customerId: review.customerId, email: review.email }, before: review })}
        variant="primary"
      >
        Confirm review
      </Button>
    </>
  );

  return (
    <Modal bodyClassName="grid gap-4 p-4 leading-5" footer={footer} onClose={onClose} open title="Review customer data">
      <div className="min-w-0">
        <div className="flex items-center justify-between gap-3">
          <h3 className="m-0 min-w-0 break-words text-ui-lg font-semibold outline-none" ref={heading} tabIndex={-1}>{checked ? title : review.email}</h3>
          {!checked ? <StatusBadge className="shrink-0" label={review.disabledAccountId ? "Sign-in disabled" : "No login on file"} tone="neutral" /> : null}
        </div>
        <p className="m-0 mt-1 break-words text-cms-muted">
          {checked ? `${site} · Customer ${review.customerId} · ${checked}` : `${site} · Choose how to handle the records below. This review won’t change them.`}
        </p>
      </div>
      {checked ? (
        <>
          <DetailList>{rows.map(([label, value]) => <DetailRow key={label} label={label}>{value}</DetailRow>)}</DetailList>
          <p className="m-0 text-cms-muted">
            No records changed. Any removal requires separate action. Copy this summary before closing to keep your decisions.
          </p>
          {copyStatus ? <p className="m-0 text-cms-muted" role="status">{copyStatus}</p> : null}
        </>
      ) : (
        <>
          {changed ? <p className="m-0 text-cms-draft" role="alert">{changed} changed during review. Check the updated details and confirm again.</p> : null}
          <Section className="border-t border-cms-line pt-3" inset={false} level={3} title="Customer profile">
            <DetailList className="gap-1">
              {review.profile.fields.map(({ label, value }) => <DetailRow key={label} label={label}>{value}</DetailRow>)}
              {!review.profile.fields.length ? <DetailRow label="Contact">Email only</DetailRow> : null}
            </DetailList>
            <DecisionField label="Profile decision" onChange={(profile) => setChoices({ ...choices, profile })} value={choices.profile} />
          </Section>
          <Section className="border-t border-cms-line pt-3" inset={false} level={3} title="Form submissions">
            {submissions?.length ? (
              <>
                <details>
                  <summary className="cursor-pointer text-cms-text">
                    {submissions.length} {submissions.length === 1 ? "submission matches" : "submissions match"} this email
                  </summary>
                  <p className="m-0 mt-1 text-cms-muted">Check the sender in Forms before acting on an email match.</p>
                  {submissions.map((entry) => (
                    <div className="mt-2 break-words text-cms-muted" key={entry.id}>
                      <p className="m-0 font-medium text-cms-text">{entry.form} · {formatDateTime(entry.submittedAt)}</p>
                      <p className="m-0">{entry.fields.join(", ")}</p>
                      <p className="m-0 text-cms-subtle">Reference {entry.id}</p>
                    </div>
                  ))}
                </details>
                <DecisionField label="Submissions decision" onChange={(submissions) => setChoices({ ...choices, submissions })} value={choices.submissions} />
              </>
            ) : <p className="m-0 text-cms-muted">{submissions ? "No submissions match this email." : "Unavailable on this site. Check separately."}</p>}
          </Section>
          <div className="flex gap-2 border-t border-cms-line pt-3 text-cms-muted">
            <ClipboardTextIcon aria-hidden="true" className="mt-0.5 shrink-0" size={15} />
            <span>{orders ? `${orders.length} linked ${orders.length === 1 ? "order" : "orders"}.` : "Orders unavailable. Check separately."} Financial records follow a separate policy.</span>
          </div>
        </>
      )}
    </Modal>
  );
}
