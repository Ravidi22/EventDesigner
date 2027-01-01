// The public inquiry form (lib/inquiries): strangers' names and phones, and a studio's catalog as it publishes it.
import { closeInquiry, deleteInquiry, fetchInquiries, fetchInquiryForm, fetchPhotoConsent, openInquiry, saveInquiryForm, savePhotoConsent } from "@/lib/inquiries/actions";
import type { Cases } from "./types";

export const INQUIRY_CASES: Cases = {
  "lib/inquiries/actions.ts#sendInquiry": {
    reason:
      "PUBLIC by design: anyone holding a studio's form address may send it an inquiry, another business's people too. It answers only ok or an error, reads nothing back, and marks only items on that form - db:verify:inquiries walks it",
  },
  "lib/inquiries/actions.ts#fetchInquiries": { call: () => fetchInquiries() },
  "lib/inquiries/actions.ts#fetchInquiryForm": { call: () => fetchInquiryForm() },
  // B's own form naming A's item: the row is left out, so a form that is on has nothing on it and is refused.
  "lib/inquiries/actions.ts#saveInquiryForm": { call: (a) => saveInquiryForm({ enabled: true, showPrices: true, intro: "B", productIds: [a.productId] }) },
  "lib/inquiries/actions.ts#closeInquiry": { call: (a) => closeInquiry(a.inquiryId, true) },
  "lib/inquiries/actions.ts#deleteInquiry": { call: (a) => deleteInquiry(a.deleteInquiryId) },
  "lib/inquiries/actions.ts#openInquiry": { call: (a) => openInquiry(a.openInquiryId, { [a.productId]: 3 }) },
  "lib/inquiries/actions.ts#fetchPhotoConsent": { as: "supplierB", call: () => fetchPhotoConsent(), expect: (r) => r === false || r === true, control: "the CALLER's own yes or no; it takes no id" },
  "lib/inquiries/actions.ts#savePhotoConsent": { as: "supplierB", call: () => savePhotoConsent(true), expect: (r) => r === true },
};
