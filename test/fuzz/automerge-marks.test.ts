import { test } from "vitest";
import { automerge, executeCollab } from "./collab";

// docs/upstream/automerge-prosemirror-marks.md: among three peers, @automerge/prosemirror draws a mark
// toggled while others' typing in its block is in flight with the text out of order, so the
// collaboration fuzz toggles none among three Automerge peers (`markPeers`). This is SEED=104's
// shrunk run with marks back; it turns red when a release fixes it, and `markPeers` can go.
const actions = [
  { kind: "type", at: [0.8209741415921599, 0.5932128380518407, 0.7941754173953086, 0.8847659172024578] },
  { kind: "type", at: [0.9479249683208764, 0.5842909538187087, 0.9656734813470393, 0.7365810011979192] },
  { kind: "type", at: [0.15491621545515954, 0.06563366670161486, 0.8256163061596453, 0.030276587465777993] },
  { kind: "send", at: [0.293791089206934, 0.322378110839054, 0.5850105199497193, 0.8852926150429994] },
  { kind: "type", at: [0.5807223850861192, 0.3184023122303188, 0.8405820382758975, 0.24132076720707119] },
  { kind: "deliver", at: [0.8968621252570301, 0.1761740252841264, 0.9544867011718452, 0.36197575903497636] },
  { kind: "undo", at: [0.2952369679696858, 0.620730624999851, 0.7109255825635046, 0.9854894464369863] },
  { kind: "type", at: [0.9037708195392042, 0.23881631810218096, 0.016916246619075537, 0.45851890789344907] },
  { kind: "flip", at: [0.7643963627051562, 0.35634045396000147, 0.24582317867316306, 0.5010617540683597] },
  { kind: "send", at: [0.778557421406731, 0.5685313493013382, 0.9365799054503441, 0.036715613678097725] },
  { kind: "deliver", at: [0.9181647745426744, 0.18437092867679894, 0.6395397898741066, 0.9442333080805838] },
  { kind: "bold", at: [0.2317958613857627, 0.2834193466696888, 0.8977728008758277, 0.11418974213302135] },
  { kind: "delete", at: [0.3829199515748769, 0.25809543184004724, 0.818942797370255, 0.3757311354856938] },
];

test.fails("three Automerge peers keep a mark toggled while typing is in flight (upstream bug)", () =>
  executeCollab({ ...automerge, markPeers: undefined }, 3, actions));
