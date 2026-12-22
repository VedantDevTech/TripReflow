"use client";

import * as React from "react";
import { Loader2, ShieldCheck, Trash2, UserPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { accountApiFetch, generateClientRecordId } from "@/lib/account/client";
import type { EmergencyContactRecord } from "@/types/account";

interface EmergencyContactsPanelProps {
  isGuestMode?: boolean;
  dynamoConfigured?: boolean;
}

const CONSENT_STATEMENT =
  "I confirm I have permission from this contact to share severe journey disruption or missed-connection alerts when enabled.";

export function EmergencyContactsPanel({
  isGuestMode = false,
  dynamoConfigured = false,
}: EmergencyContactsPanelProps) {
  const [contacts, setContacts] = React.useState<EmergencyContactRecord[]>([]);
  const [isLoading, setIsLoading] = React.useState(false);
  const [isSaving, setIsSaving] = React.useState(false);
  const [feedback, setFeedback] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);

  const [contactName, setContactName] = React.useState("");
  const [relationship, setRelationship] = React.useState("Family");
  const [phoneE164, setPhoneE164] = React.useState("");
  const [email, setEmail] = React.useState("");
  const [consentGranted, setConsentGranted] = React.useState(false);

  React.useEffect(() => {
    if (isGuestMode || !dynamoConfigured) return;
    let active = true;
    setIsLoading(true);
    accountApiFetch<{ contacts?: EmergencyContactRecord[] }>(
      "/api/account/emergency-contacts"
    )
      .then((res) => {
        if (active && res.ok && res.data?.contacts) {
          setContacts(res.data.contacts);
        }
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [isGuestMode, dynamoConfigured]);

  const handleAddContact = async () => {
    setError(null);
    setFeedback(null);

    if (contactName.trim().length < 2) {
      setError("Enter a contact name.");
      return;
    }
    if (!/^\+[1-9]\d{7,14}$/.test(phoneE164.trim())) {
      setError("Enter phone in international E.164 format (e.g. +919876543210).");
      return;
    }
    if (!consentGranted) {
      setError("Explicit user consent is required before saving an emergency contact.");
      return;
    }

    const payload = {
      contactId: generateClientRecordId("ec"),
      contactName: contactName.trim(),
      relationship: relationship.trim() || "Family",
      phoneE164: phoneE164.trim(),
      email: email.trim() || undefined,
      notifyOnSevereDisruption: true,
      notifyOnMissedLastConnection: true,
      consentGranted: true,
      consentStatement: CONSENT_STATEMENT,
      consentTimestampISO: new Date().toISOString(),
    };

    if (isGuestMode) {
      const nowISO = new Date().toISOString();
      setContacts((prev) => [
        {
          ...payload,
          ownerSub: "GUEST_DEMO_ISOLATED",
          createdAtISO: nowISO,
          updatedAtISO: nowISO,
        },
        ...prev,
      ]);
      setContactName("");
      setPhoneE164("");
      setEmail("");
      setConsentGranted(false);
      setFeedback("Added to isolated Guest Demo preview only.");
      return;
    }

    setIsSaving(true);
    try {
      const res = await accountApiFetch<{ contact: EmergencyContactRecord }>(
        "/api/account/emergency-contacts",
        { method: "POST", body: payload }
      );
      if (!res.ok || !res.data?.contact) {
        setError(res.message ?? "Could not save emergency contact.");
        return;
      }
      setContacts((prev) => [res.data!.contact, ...prev]);
      setContactName("");
      setPhoneE164("");
      setEmail("");
      setConsentGranted(false);
      setFeedback("Emergency contact saved with recorded consent.");
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async (contactId: string) => {
    if (isGuestMode) {
      setContacts((prev) => prev.filter((c) => c.contactId !== contactId));
      return;
    }
    const res = await accountApiFetch(
      `/api/account/emergency-contacts?contactId=${encodeURIComponent(contactId)}`,
      { method: "DELETE" }
    );
    if (res.ok) {
      setContacts((prev) => prev.filter((c) => c.contactId !== contactId));
      setFeedback("Emergency contact removed.");
    } else {
      setError(res.message ?? "Could not delete emergency contact.");
    }
  };

  return (
    <section className="rounded-2xl border border-border bg-card p-5 sm:p-6 shadow-subtle space-y-4">
      <div className="flex items-center gap-2.5">
        <ShieldCheck className="h-4 w-4 text-primary" />
        <h2 className="text-base font-semibold">
          Emergency Contacts (Consent Required)
        </h2>
      </div>
      <p className="text-xs text-muted-foreground leading-relaxed">
        Stored securely in your private account for future severe-disruption notifications. No SMS or email messages are sent automatically without active notification setup.
      </p>

      {isLoading ? (
        <p className="text-xs text-muted-foreground inline-flex items-center gap-2">
          <Loader2 className="h-3.5 w-3.5 animate-spin" />
          Loading saved contacts...
        </p>
      ) : contacts.length > 0 ? (
        <ul className="space-y-2 text-xs">
          {contacts.map((c) => (
            <li
              key={c.contactId}
              className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-background px-3.5 py-2.5"
            >
              <div>
                <p className="font-semibold">
                  {c.contactName}{" "}
                  <span className="font-normal text-muted-foreground">
                    ({c.relationship})
                  </span>
                </p>
                <p className="text-[11px] text-muted-foreground">
                  {c.phoneE164}
                  {c.email ? ` • ${c.email}` : ""} • Consent recorded{" "}
                  {c.consentTimestampISO.slice(0, 10)}
                </p>
              </div>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                className="text-destructive hover:text-destructive"
                onClick={() => handleDelete(c.contactId)}
              >
                <Trash2 className="h-3.5 w-3.5" />
                Remove
              </Button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-xs text-muted-foreground rounded-xl border border-dashed border-border p-3">
          No emergency contacts saved yet.
        </p>
      )}

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4 pt-1">
        <input
          type="text"
          value={contactName}
          onChange={(e) => setContactName(e.target.value)}
          placeholder="Full name"
          className="h-10 rounded-xl border border-input bg-background px-3 text-xs"
        />
        <input
          type="text"
          value={relationship}
          onChange={(e) => setRelationship(e.target.value)}
          placeholder="Relationship"
          className="h-10 rounded-xl border border-input bg-background px-3 text-xs"
        />
        <input
          type="tel"
          value={phoneE164}
          onChange={(e) => setPhoneE164(e.target.value)}
          placeholder="+919876543210"
          className="h-10 rounded-xl border border-input bg-background px-3 text-xs"
        />
        <input
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="Email (optional)"
          className="h-10 rounded-xl border border-input bg-background px-3 text-xs"
        />
      </div>

      <label className="flex items-start gap-2.5 text-xs cursor-pointer">
        <input
          type="checkbox"
          checked={consentGranted}
          onChange={(e) => setConsentGranted(e.target.checked)}
          className="mt-0.5 h-4 w-4 rounded border-input"
        />
        <span className="text-muted-foreground leading-relaxed">
          {CONSENT_STATEMENT}
        </span>
      </label>

      {error && (
        <p role="alert" className="text-xs font-medium text-destructive">
          {error}
        </p>
      )}
      {feedback && (
        <p role="status" className="text-xs font-medium text-emerald-700 dark:text-emerald-300">
          {feedback}
        </p>
      )}

      <div>
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={isSaving || (!isGuestMode && !dynamoConfigured)}
          onClick={handleAddContact}
        >
          {isSaving ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <UserPlus className="h-3.5 w-3.5" />
          )}
          Add Emergency Contact
        </Button>
      </div>
    </section>
  );
}
