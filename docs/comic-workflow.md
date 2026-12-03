# Comic Pilot Workflow

Use this manual workflow to adapt prose into a short comic. Record the canon,
plan, references, prompts, rendered pages, findings, and repairs as separate
artifacts. This is an experimental procedure, not an implemented comic command
or schema extension. Existing film schemas do not validate comic pages.

## 1. Fix the brief and canon

1. Record the source passage, page count, reading direction, language, visual
   style, violence treatment, and delivery format.
2. Extract characters, roles, locations, objects, injuries, and event order.
   Separate source facts, explicit user changes, and proposed additions.
3. Apply user changes throughout the adaptation. If a wounded soldier becomes
   a civilian, update clothing, dialogue, references, and prompts together.
4. Record unresolved facts; resolve story-critical gaps before generation.
   Keep minor invented design details visibly provisional.

## 2. Establish visual references

1. Separate identity photographs, style inspiration, and costume references.
   Record which reference controls each decision.
2. Develop character sheets in the intended drawing style. Preserve identity
   anchors while simplifying shapes; do not confuse a grayscale portrait with
   a stylized noir drawing.
3. Use readable faces, plain backgrounds, consistent scale, turnarounds, and
   expressions. Reserve dramatic scene lighting for the pages.
4. Define recurring secondary characters too. Give visually adjacent characters
   distinct face shapes, hair, facial hair, builds, and clothing silhouettes.
   Create at least a small identity reference strip when a secondary character
   must remain recognizable across panels.
5. Record approval and version per reference. Reuse existing approvals; request
   decisions only for unresolved design or canon changes.

## 3. Plan pages and continuity before prompts

1. Divide the story into pages with a clear setup, escalation, and ending.
   Decide panel count, grid, relative panel size, and reading order.
2. Give each panel one drawable main moment. Put simultaneous supporting action
   in the background only when it remains legible.
3. Write the framing, visible cast, action, exact dialogue, captions, and sound
   effects for every panel. Keep adaptation edits traceable to the source.
4. Sketch the geography: exits, obstacles, directions, levels, and landmarks.
   Distinguish platform from ground, inside from outside, and foreground from
   background. Fix travel and threat directions.
5. Track every relevant character and object through the sequence. Establish
   handoffs, drops, pickups, and movements before later actions depend on them.
6. Label intentional gutter ellipses. Omit only actions the reader can infer
   without confusing identity, position, or causality. Show a critical handoff
   instead of asking narration to explain an impossible drawing.

Use a panel ledger. Add rows for off-panel characters whose state matters;
being outside the frame does not reset their location or inventory.

| Page / panel | Character / object | Expected position | Action / role | State / custody | Transition into next appearance |
|---|---|---|---|---|---|
| Fill in | Named identity or specific object | Level, side, landmark | One visible moment | Wardrobe, injury, blood, held item | Shown movement, explicit ellipsis, or unchanged |

Review this plan with the user before generation when that review is requested.
An approved prompt fixes intent; it does not approve an image not yet produced.

## 4. Prepare prompts and references

1. Compile the page prompt from the recorded canon and panel ledger. Include
   exact text, panel grid, identity references, geography, and state constraints.
2. Assign each input image a role: identity, wardrobe, style, spatial continuity,
   or edit target. Do not let a style reference replace a character's face.
3. State visual distinctions between characters likely to blend. Names alone
   do not prevent identity substitution.
4. Keep the full request and reference versions. Record unavailable model,
   billing, or seed metadata as unavailable; never invent values to fill a form.

## 5. Generate and inspect sequentially

1. Generate one page at a time with the approved identity references.
2. Open the actual returned file before treating it as a continuity reference
   for another page. Reject or repair defects that later pages would inherit.
3. Attach the preceding inspected page for environment and staging continuity,
   alongside character references. Keep its review status distinct from approval.
4. Save the image as a versioned candidate. A successful tool call means an
   image exists; it does not mean the page passed quality review.

## 6. Review the pixels against the plan

Inspect the complete page for reading order, then each panel at a size where
faces, hands, objects, and lettering can be judged. Compare against reference
images and the preceding/following panels. Review pages together at boundaries.
Do not infer a correct picture from a correct prompt or caption.

| Check | Evidence to inspect | Failure examples |
|---|---|---|
| Identity | Face, hair, facial hair, build, costume against the assigned reference | A civilian inherits the soldier's face; a caption says one name but the drawing depicts another |
| Cast count | Count each named identity separately within the panel | Two versions of the same soldier; a missing or substituted civilian |
| Position | Level, side, landmark, and orientation against the ledger | A character fires from a platform they never reached, then appears below |
| Movement | Trace each character's appearances and intervening actions | Unexplained teleportation; an unsupported change from carried to standing |
| Role and causality | Match the visible actor to the planned action | The wrong person shoots; someone carries an injured person while needing both hands for another action |
| Object identity | Compare shape, type, and distinctive features across appearances | A dropped revolver becomes a semiautomatic pistol |
| Object custody | Trace possession, holstering, drops, pickups, and handoffs | An object appears in a hand without a plausible transfer |
| Physical state | Injury, blood, damage, fatigue, and ability to move | A stained hoodie becomes clean; a badly wounded person suddenly acts healthy |
| Wardrobe | Clothing layers, equipment, accessories, and hand treatment | Gloves appear or disappear without a change; civilian clothing becomes tactical equipment |
| Spatial logic | Travel direction, attack direction, landmarks, eyelines, levels | The loading platform switches sides; a threat approaches from the wrong direction |
| Drawing clarity | Hands, limbs, silhouettes, body separation, and contact | Merged bodies hide who is attacked; impossible hand placement changes the action |
| Lettering | Exact words, accents, speaker, balloon tail, reading order, and placement | Missing narration; a balloon points to the wrong person; text hides the key action |
| Page structure | Count panels and inspect grid and narrative order | Extra inserts change the sequence; the final beat is missing |

Treat identity ambiguity, duplicates, impossible positions, broken causality,
and missing critical state transitions as blocking visual defects. If the
pixels do not clearly establish who acts, record a finding even when the
caption supplies the intended name.

Repository tests and schema checks verify tooling and structured data. They
cannot certify rendered identity, anatomy, geography, or comic continuity.
Report mechanical validation separately from visual review.

## 7. Record evidence and repair failures

Use a finding table rather than a generic assurance that continuity was checked.

| Finding | Page / panel / version | Expected from canon or plan | Actually visible | Severity | Required repair | Recheck evidence / status |
|---|---|---|---|---|---|---|
| Fill in | Exact image and panel | Specific expectation | Pixel-based observation | Blocking or minor | Smallest useful change | Corrected file and visible result, or unresolved |

1. Mark a failed version rejected or superseded. Preserve the file and original
   prompt; do not silently replace it or leave it listed as the current result.
2. Correct missing or ambiguous upstream identity references, state, or staging
   before compiling a repair request. Reusing the same ambiguous description
   does not address the cause.
3. Specify the edit target, failing panels, exact changes, and locked elements.
   Separate identity repairs from prop/state repairs when a combined request
   leaves some changes undone.
4. Generate a sibling version. Reopen it and verify that every requested change
   actually happened. A successful edit request is not evidence of a repair.
5. Recheck the entire page and its neighbors for collateral changes to text,
   identities, anatomy, clothing, and geography.
6. Allow at most two repair cycles per artifact before returning to its plan or
   references. If unresolved, record the upstream issue and decision needed;
   do not keep rerolling or declare success.

Use the scaffold's self-review verdicts: **pass**, **fixed**, or **flagged**.
Use **fixed** only after inspecting the corrected output and confirming the
listed repairs. Use **flagged** when a blocking finding remains unresolved or
the visible evidence is ambiguous. State the reviewed scope and any minor
remaining issues. Human approval is a separate decision.

## 8. Deliver the reviewed versions

Save the page plan, panel ledger, exact prompts, reference versions, generated
candidates, generation provenance, and evidence-based review in the project.
List the current page filenames explicitly and retain rejected versions for
comparison. Explain what was repaired, what was visually rechecked, and what
still needs a decision. Do not describe drafts or flagged pages as approved.

## Worked continuity example

The Cheji pilot exposed an identity failure: a man intended as Israel looked
like Lobo. This made the soldier appear to fire from the platform and then
rescue Cheji from below, and made two Lobos appear in the aftermath panel.
The caption naming Israel did not make the drawing coherent.

| Beat | Lobo | Israel | Tiago | Cheji's pistol |
|---|---|---|---|---|
| Corridor | Carry Tiago | Escort civilians | Carried, wounded, stained pale hoodie | With Cheji |
| Handoff | Stay below and pass Tiago upward | Receive Tiago from the platform | Move onto platform with support | With Cheji |
| Runner attack | Remain below beside Cheji | Remain on platform | Stay above with a civilian | Fall to ground |
| Covering fire | Remain below | Fire from above; visibly distinct civilian face and clothes | Stay above, retain injury and blood | Remain on ground |
| Rescue attempt | Pull Cheji from below | Remain above | Stay above with support | Remain near Lobo's knee |
| Final shot | Pick up Cheji's pistol and fire from below | Begin descent off-panel afterward | Stay above | In Lobo's hand; same semiautomatic type |
| Aftermath | Kneel beside Cheji, one Lobo only | Remove runner below; same civilian identity | Stay above, still wounded and stained | Lowered in Lobo's hand |

Resolve Israel's visual identity before another generation run. Keep him
clean-shaven with straight side-parted hair, a narrow face, and an open civilian
jacket; preserve Lobo's stubble, broader build, and tactical vest. Also inspect
the gun silhouette, blood persistence, and hands instead of checking only the
two reported identity defects.
