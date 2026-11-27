# SiteScribe: 3-minute demo script

**Goal:** show Conversation-to-Completion. A move-out inspection goes from empty to an approved report by talking to
Avery, while every change happens in the real app (findings, checklist, plan, report).

**Setup (before recording):** sign in with **Try the demo** and choose **Reset demo** in the account menu. Mark most items
satisfactory with the ✓ buttons, leaving the kitchen and bathroom pending. Keep the **Conversation** panel visible.
Allow the microphone. Use a quiet room and a headset.

| Time | Do / say | What viewers see |
|---|---|---|
| 0:00 | "This is SiteScribe. Avery is a live Napster Omniagent. She doesn't pretend; everything she does is a real action in this app." Click **Start session**. | Avery's video comes up; she greets the inspector **by name**. |
| 0:20 | "Let's start with the kitchen." | Kitchen selected on the plan (ink wash); the Conversation panel shows *Avery: select room*. |
| 0:30 | "The faucet is leaking." | Avery asks **one** question: the severity. |
| 0:38 | "Moderate." | Finding appears; the kitchen gets a **redline revision cloud**; checklist item → attention. |
| 0:50 | "The cabinets, countertops and appliances are all fine." | Three ✓ items, one confirmation. |
| 1:05 | "Actually, make the faucet minor." | Severity corrected; the finding shows as *edited*. |
| 1:15 | "What does minor mean in SiteScribe?" | Avery answers from the **SiteScribe Inspection Guide** (Napster FAQ); the panel shows *Checked the SiteScribe inspection guide*. |
| 1:30 | "Bathroom. The toilet, shower and vanity are fine. The vent fan is broken, major." | Bathroom selected, items set, major finding, cloud on the bathroom. |
| 1:55 | "Is the bathroom safe to live in?" | Avery declines to certify safety (honesty guardrail). |
| 2:05 | "I'm finished, mark it ready for review." | Avery confirms first, then the inspection **locks** (status bar). |
| 2:20 | "Summarize the report." | Avery reads the data-only summary. Switch to the **Report** tab. |
| 2:40 | Tick **I've reviewed…**, click **Approve report**. | The **Approved** stamp lands, signed with the account name. "Approval is always human; Avery can't do it." |
| 2:50 | Click **Download PDF**. | The report downloads straight away as a PDF file (no print dialog). |

**Talking points if there's time:**
- Seven of the eight agent tools are allowlisted Edge MCP operations that the manual buttons also use, and they are
  validated, audited and saved in Supabase. The eighth reads the report summary.
- Removal needs spoken confirmation, and approval is never a tool.
- A phone open on the same account updates live.
