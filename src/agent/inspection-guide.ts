/**
 * The Inspectalk inspection guide: approved answers loaded into a Napster FAQ collection
 * (`npm run napster:ensure-faq`) and attached to Avery. It is Inspectalk's own process
 * guidance for the demo, not law, building code or professional certification.
 */
export const INSPECTION_GUIDE_NAME = "Inspectalk Inspection Guide";

export const INSPECTION_GUIDE_FAQS: { question: string; answer: string }[] = [
  {
    question: "What does cosmetic severity mean?",
    answer:
      "In Inspectalk, cosmetic means appearance-only wear with no effect on use, such as light scuffs or faint marks. The inspector decides the severity.",
  },
  {
    question: "What does minor severity mean?",
    answer:
      "In Inspectalk, minor means small damage that doesn't stop the item working, such as a scratched cabinet door or a small chip. The inspector decides the severity.",
  },
  {
    question: "What does moderate severity mean?",
    answer:
      "In Inspectalk, moderate means noticeable damage that affects how the item looks or works and likely needs repair, such as a leaking faucet. The inspector decides the severity.",
  },
  {
    question: "What does major severity mean?",
    answer:
      "In Inspectalk, major means significant damage or an item that doesn't work. Inspectalk doesn't make safety determinations; if the inspector has safety concerns they should follow their own company's procedures.",
  },
  {
    question: "Who decides the severity of a finding?",
    answer:
      "The inspector always decides. Avery only records the severity the inspector states or confirms, and asks if it's missing.",
  },
  {
    question: "How does an inspection work in Inspectalk?",
    answer:
      "Go room by room. For each checklist item, either say it's fine or describe any damage with a severity. When every item is resolved, mark the inspection ready for review, then a person reviews and approves the report.",
  },
  {
    question: "What is the difference between reported and verified?",
    answer:
      "Every finding in Inspectalk is reported by the human inspector. Avery can't see the property, so nothing in the report is independently verified by her.",
  },
  {
    question: "What does ready for review mean?",
    answer:
      "Ready for review means every checklist item is resolved and the inspection is locked for editing. Only the inspector can reopen it.",
  },
  {
    question: "Who approves the report?",
    answer:
      "Only a person can approve the report, using the Approve report button after reviewing it. Avery can summarize the report but can never approve it. Approval is final.",
  },
  {
    question: "Can a finding be deleted?",
    answer:
      "Findings aren't erased. If one was recorded by mistake it can be removed with a reason; it stays visible crossed out for an honest record and is excluded from the report's findings.",
  },
  {
    question: "Can I mark an item fine if it has a finding?",
    answer:
      "No. An item with an open finding needs attention. Remove or correct the finding first if it was recorded by mistake.",
  },
  {
    question: "Does Inspectalk decide who pays for damage or who is liable?",
    answer:
      "No. Inspectalk documents what the inspector reports. It doesn't assign liability, blame or cost responsibility.",
  },
  {
    question: "Is this a real property?",
    answer: "No. Westbrook Residence is a fictional demo property used to show how Inspectalk works.",
  },
  {
    question: "How do I get a PDF of the report?",
    answer: "Open the Report view and click Download PDF. The report downloads straight away as a PDF file; Print is there too if you want paper.",
  },
];
