"use client";

import {
  approveBankVerification,
  getBankVerifications,
  rejectBankVerification,
  type BankVerificationRequest,
} from "@/lib/admin-api";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { format } from "date-fns";
import {
  CheckCircle2,
  Clock3,
  ExternalLink,
  FileText,
  Landmark,
  Loader2,
  X,
  XCircle,
} from "lucide-react";
import { useMemo, useState } from "react";

/* ------------------------------------------------------------------ */
/* Bank Verifications — providers submit bank details (first time or   */
/* a change) with a statement; nothing becomes active until an admin   */
/* approves here. Approval first places the bank on the provider's     */
/* Stripe Connect account when they have one.                          */
/* ------------------------------------------------------------------ */

const STATUS_TABS: Array<{ key: string; label: string }> = [
  { key: "all", label: "All" },
  { key: "pending", label: "Pending" },
  { key: "approved", label: "Approved" },
  { key: "rejected", label: "Rejected" },
];

function apiError(error: unknown, fallback: string) {
  const maybe = error as { response?: { data?: { message?: string } }; message?: string };
  return maybe?.response?.data?.message || maybe?.message || fallback;
}

function fmtDate(iso?: string | null) {
  if (!iso) return "—";
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "—" : format(d, "dd MMM yyyy, HH:mm");
}

function statusPillClass(status: string) {
  // globals.css me sirf completed (green) tayyar hai; pending/rejected
  // ke rang inline diye hain taake halat saaf nazar aye.
  return status === "approved" ? "status-pill completed" : "status-pill";
}

function statusPillStyle(status: string) {
  if (status === "rejected")
    return { color: "#b91c1c", background: "#fdecec" } as const;
  if (status === "pending")
    return { color: "#92400e", background: "#fffbeb" } as const;
  return undefined;
}

function statusLabel(status: string) {
  if (status === "approved") return "Approved";
  if (status === "rejected") return "Rejected";
  return "Pending Verification";
}

export function BankVerificationsPageContent() {
  const queryClient = useQueryClient();
  const [status, setStatus] = useState("all");
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<BankVerificationRequest | null>(null);
  const [rejectReason, setRejectReason] = useState("");
  const [actionError, setActionError] = useState("");

  const requestsQuery = useQuery({
    queryKey: ["admin-bank-verifications"],
    queryFn: () => getBankVerifications(),
  });

  const all = useMemo(() => requestsQuery.data ?? [], [requestsQuery.data]);
  const counts = useMemo(
    () => ({
      pending: all.filter((r) => r.status === "pending").length,
      approved: all.filter((r) => r.status === "approved").length,
      rejected: all.filter((r) => r.status === "rejected").length,
    }),
    [all]
  );

  const items = useMemo(() => {
    const q = search.trim().toLowerCase();
    return all.filter((r) => {
      if (status !== "all" && r.status !== status) return false;
      if (!q) return true;
      return (
        r.provider.name.toLowerCase().includes(q) ||
        r.provider.email.toLowerCase().includes(q) ||
        r.bankName.toLowerCase().includes(q)
      );
    });
  }, [all, status, search]);

  const approveMutation = useMutation({
    mutationFn: (id: string) => approveBankVerification(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["admin-bank-verifications"] });
      setSelected(null);
      setActionError("");
    },
    onError: (error) =>
      setActionError(
        apiError(error, "Approval failed. The bank details were not activated.")
      ),
  });

  const rejectMutation = useMutation({
    mutationFn: (params: { id: string; reason: string }) =>
      rejectBankVerification(params.id, params.reason),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["admin-bank-verifications"] });
      setSelected(null);
      setRejectReason("");
      setActionError("");
    },
    onError: (error) => setActionError(apiError(error, "Rejection failed.")),
  });

  const cards = [
    { label: "Pending review", value: counts.pending, icon: Clock3, cls: "" },
    { label: "Approved", value: counts.approved, icon: CheckCircle2, cls: "green" },
    { label: "Rejected", value: counts.rejected, icon: XCircle, cls: "red" },
  ];

  const busy = approveMutation.isPending || rejectMutation.isPending;

  return (
    <div className="data-page" data-page>
      <div className="data-page-header" data-page-header>
        <div>
          <h1 className="page-title">Bank Verifications</h1>
          <p className="page-subtitle">
            Providers submit bank details — first time and changes — with a
            bank statement. Details only become active for payouts after
            approval here (and a Stripe check where the provider has a
            Stripe Connect account).
          </p>
        </div>
      </div>

      <div className="dash-stats">
        {cards.map((card) => (
          <div className="dash-stat-card" key={card.label}>
            <span className={`dash-stat-icon ${card.cls}`}>
              <card.icon size={20} />
            </span>
            <div>
              <p>{card.label}</p>
              <strong>{card.value.toLocaleString("en-GB")}</strong>
            </div>
          </div>
        ))}
      </div>

      <div className="booking-filters">
        <input
          className="booking-search"
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Search by provider name, email or bank"
          type="search"
          value={search}
        />
        <div className="filter-pills">
          {STATUS_TABS.map((tab) => (
            <button
              className={status === tab.key ? "filter-pill active" : "filter-pill"}
              key={tab.key}
              onClick={() => setStatus(tab.key)}
              type="button"
            >
              {tab.label}
            </button>
          ))}
        </div>
        <button
          className="booking-filter-reset"
          onClick={() => {
            setSearch("");
            setStatus("all");
          }}
          type="button"
        >
          Reset
        </button>
      </div>

      <div className="table-card prov-table-card">
        {requestsQuery.isLoading ? (
          <div className="empty-state">
            <Loader2 size={22} /> Loading bank verification requests...
          </div>
        ) : requestsQuery.isError ? (
          <div className="error-state">
            We could not load bank verification requests. Please check your
            internet connection and try again.
            <button
              className="booking-filter-reset"
              onClick={() => requestsQuery.refetch()}
              style={{ marginLeft: 10 }}
              type="button"
            >
              Retry
            </button>
          </div>
        ) : items.length === 0 ? (
          <div className="empty-state">
            {search || status !== "all"
              ? "No bank verification requests match this filter."
              : "No bank verification requests yet. When a provider adds or changes their bank details in the app, the request will appear here for review."}
          </div>
        ) : (
          <table className="admin-table">
            <thead>
              <tr>
                <th>Provider</th>
                <th>Type</th>
                <th>Bank</th>
                <th>Account</th>
                <th>Sort code</th>
                <th>Submitted</th>
                <th>Status</th>
                <th>Open</th>
              </tr>
            </thead>
            <tbody>
              {items.map((r) => (
                <tr key={r.id}>
                  <td>
                    <strong>{r.provider.name || "—"}</strong>
                    <br />
                    <span style={{ color: "#666", fontSize: 12 }}>
                      {r.provider.email}
                    </span>
                  </td>
                  <td>{r.type === "initial" ? "First-time setup" : "Change"}</td>
                  <td>
                    {r.bankName || "—"}
                    <br />
                    <span style={{ color: "#666", fontSize: 12 }}>
                      {r.accountHolderName}
                    </span>
                  </td>
                  <td>{r.accountNumberMasked || "—"}</td>
                  <td>{r.sortCodeMasked || "—"}</td>
                  <td>{fmtDate(r.createdAt)}</td>
                  <td>
                    <span
                      className={statusPillClass(r.status)}
                      style={statusPillStyle(r.status)}
                    >
                      {statusLabel(r.status)}
                    </span>
                  </td>
                  <td>
                    <button
                      className="booking-filter-reset"
                      onClick={() => {
                        setSelected(r);
                        setRejectReason("");
                        setActionError("");
                      }}
                      type="button"
                    >
                      {r.status === "pending" ? "Review" : "View"}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {selected ? (
        <div
          className="training-modal-overlay"
          onClick={() => (busy ? null : setSelected(null))}
          role="presentation"
        >
          <div
            className="training-modal-panel"
            onClick={(e) => e.stopPropagation()}
            role="dialog"
          >
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
              }}
            >
              <h2>
                <Landmark size={20} style={{ verticalAlign: "-3px" }} /> Bank
                verification
              </h2>
              <button
                aria-label="Close"
                className="booking-filter-reset"
                disabled={busy}
                onClick={() => setSelected(null)}
                type="button"
              >
                <X size={18} />
              </button>
            </div>

            <p style={{ marginTop: 8 }}>
              <strong>{selected.provider.name || "—"}</strong> ·{" "}
              {selected.provider.email}
              {selected.provider.phoneNumber
                ? ` · ${selected.provider.phoneNumber}`
                : ""}
            </p>
            <p style={{ color: "#666", fontSize: 13 }}>
              {selected.type === "initial"
                ? "First-time bank setup"
                : "Bank details change"}{" "}
              · Submitted {fmtDate(selected.createdAt)} ·{" "}
              {statusLabel(selected.status)}
              {selected.status === "approved"
                ? ` · Reviewed ${fmtDate(selected.reviewedAt)}${
                    selected.stripeVerified ? " · Verified by Stripe" : ""
                  }`
                : ""}
            </p>

            <label className="modal-label">Account holder</label>
            <p>{selected.accountHolderName || "—"}</p>
            <label className="modal-label">Bank</label>
            <p>{selected.bankName || "—"}</p>
            <label className="modal-label">Account number</label>
            <p>{selected.accountNumberMasked || "—"}</p>
            <label className="modal-label">Sort code</label>
            <p>{selected.sortCodeMasked || "—"}</p>

            <label className="modal-label">Bank statement</label>
            {selected.statementUrl ? (
              <p>
                <a
                  href={selected.statementUrl}
                  rel="noreferrer"
                  target="_blank"
                >
                  <FileText size={15} style={{ verticalAlign: "-2px" }} /> Open
                  statement <ExternalLink size={13} />
                </a>
              </p>
            ) : (
              <p>No statement attached.</p>
            )}

            {selected.status === "rejected" ? (
              <>
                <label className="modal-label">Rejection reason</label>
                <p>{selected.rejectionReason || "—"}</p>
              </>
            ) : null}

            {selected.status === "pending" ? (
              <>
                {actionError ? (
                  <p style={{ color: "#b91c1c", marginTop: 10 }}>{actionError}</p>
                ) : null}
                <label className="modal-label">
                  Rejection reason (required to reject)
                </label>
                <textarea
                  className="modal-input"
                  onChange={(e) => setRejectReason(e.target.value)}
                  placeholder="e.g. The statement does not match the account details"
                  rows={3}
                  value={rejectReason}
                />
                <div className="modal-actions">
                  <button
                    className="booking-filter-reset"
                    disabled={busy || !rejectReason.trim()}
                    onClick={() =>
                      rejectMutation.mutate({
                        id: selected.id,
                        reason: rejectReason.trim(),
                      })
                    }
                    type="button"
                  >
                    {rejectMutation.isPending ? "Rejecting..." : "Reject"}
                  </button>
                  <button
                    className="filter-pill active"
                    disabled={busy}
                    onClick={() => approveMutation.mutate(selected.id)}
                    type="button"
                  >
                    {approveMutation.isPending
                      ? "Approving..."
                      : "Approve & Activate"}
                  </button>
                </div>
                <p style={{ color: "#666", fontSize: 12, marginTop: 8 }}>
                  Approving places this bank on the provider&apos;s Stripe
                  Connect account first when they have one. If Stripe refuses
                  it, the details are not activated and the request stays
                  pending.
                </p>
              </>
            ) : null}
          </div>
        </div>
      ) : null}
    </div>
  );
}
