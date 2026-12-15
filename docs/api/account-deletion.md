# Account deletion

`DELETE /api/v1/me`: user token. The in-app screen is **Profile → Settings → Delete my account**
(`mobile/src/app/(app)/(tabs)/(profile)/delete-account.tsx`). The public page for people without the app is
`/account-deletion.html` on the customer web app (source `mobile/public/account-deletion.html`).

## Responses

| Status | When                                                                                                    |
| ------ | ------------------------------------------------------------------------------------------------------- |
| 204    | Deleted. Every refresh token is revoked; the app clears its local session.                              |
| 409    | `account.open_items`: something the user paid for is still in progress. Nothing is changed (see below). |
| 401    | No token, or the account is already deleted.                                                            |
| 403    | `user.blocked`.                                                                                         |

```json
{
  "status": 409,
  "code": "account.open_items",
  "title": "Your account has bookings or orders in progress.",
  "items": [
    { "type": "consultation", "id": "…", "number": "JK-C-1001" },
    { "type": "shopOrder", "id": "…", "number": "JK-O-2001" },
    { "type": "pooja", "id": "…", "number": "JK-P-3001" }
  ]
}
```

Open means: a **consultation** that is Confirmed and has not ended yet; a **shop order** that is Paid, Packed or Shipped; a
**pooja booking** that is AdvancePaid, FullyPaid or Scheduled. The server never moves money on its own: the user waits, or
support cancels and refunds from the admin panel (audited as usual), then the user deletes again.

## What happens (one transaction)

| Data                                                                | Action                                                                                |
| ------------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| Birth profiles and their cached charts, addresses, match reports    | Deleted                                                                               |
| Device (push) tokens, notifications, notification preferences, cart | Deleted                                                                               |
| Consultation bookings                                               | Kept; birth profile link, question, Meet link and admin notes removed                 |
| Shop orders                                                         | Kept; address snapshot reduced to the state (GST place of supply), notes removed      |
| Pooja bookings                                                      | Kept; participants, sankalp and admin notes removed                                   |
| Unpaid holds (PendingPayment)                                       | Marked Expired, as they would lapse anyway                                            |
| Payments, refunds, invoices                                         | Kept (no personal fields; stored webhooks were already stripped of contact/email/VPA) |
| User row                                                            | Phone and Firebase uid set to `deleted`; name, email, gender cleared; soft-deleted    |
| Refresh tokens                                                      | All revoked                                                                           |
| Audit log                                                           | `account.delete` with counts only                                                     |

After the commit the Firebase Auth user is deleted with the Admin SDK (`IFirebaseUserDeleter`). A failure there is logged
(user id only) and does not undo the deletion: the Firebase user can no longer reach any of our data, because the uid no
longer matches a user. Signing up again with the same number creates a new, empty account.

Access tokens already issued stop working at once: `ActiveAccountMiddleware` rejects a token whose user is deleted or blocked.

## Requests without the app

Requests that arrive by email or WhatsApp (see the public page) are handled by support within 7 days:

1. Confirm the request comes from the registered number (WhatsApp from that number, or a call-back to it).
2. Optionally block the user in the admin panel while checking, so nothing new is booked.
3. The **owner** opens the user in the admin panel and uses **Delete account**:
   `DELETE /api/v1/admin/users/{id}` (owner only). Same rules and same result as `DELETE /me`, also for a blocked user;
   a 409 lists the open items to finish or refund first. The audit entry names the owner as the actor.
4. Reply to the user when done.

## Tests

`HardeningTests` (integration): deletion happy path, 409 with open items, tokens rejected afterwards, owner deletion
(astrologer gets 403, blocked user, audit actor).
`AccountDeletionServiceTests` (unit): open-item rules, every scrubbed field, Firebase failure, address anonymisation.
Mobile: `accountDeletion.test.ts`.
