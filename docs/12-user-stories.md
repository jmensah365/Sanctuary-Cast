# User stories

These stories describe what each person at the church needs from the app, grouped by area and tagged with the milestone that delivers them (see [10-roadmap.md](10-roadmap.md)). Each story has acceptance criteria that a test or a real service can check. Technical requirements that implement them are in [13-technical-requirements.md](13-technical-requirements.md).

## Roles

| Role | Who | What they care about |
| --- | --- | --- |
| Operator | Media team volunteer running the console | Getting the right thing on screen fast, never being surprised |
| Preacher | Pastor or guest speaker | Verses appear when cited, without stopping to wait |
| Worship leader | Leads the songs, in English and Twi | Lyrics keep up with the band, including repeats |
| Tech lead | Sets up the laptop, displays and audio | Install, configure and recover without a developer |
| Congregation | People in the room and online | Readable text on screen and on the stream |
| Member | Uses the companion app after the service | Revisit the sermon and its verses |

Story IDs are stable. Priority: **Must** (the milestone fails without it), **Should**, **Could**.

## Service planning

| ID | Story | Acceptance criteria | Priority | Milestone |
| --- | --- | --- | --- | --- |
| US-01 | As an operator, I want to build a service plan of songs, scriptures, slides and timers, so that I can follow the order of service. | Items can be added, reordered by drag, removed; plan saves automatically; plan reopens after restart. | Must | M1 |
| US-02 | As an operator, I want to duplicate last week's plan, so that recurring items take seconds to set up. | Duplicate copies all items with a new date; original unchanged. | Should | M1 |
| US-03 | As an operator, I want to search any verse by typing a reference like "jn 3 16", so that I can show it by hand. | Typed references parse with the same parser as speech; result shows in under 200 ms. | Must | M1 |
| US-04 | As an operator, I want to pick the default Bible translation per service, so that the church's usual version appears. | KJV, ASV, WEB and BSB available; NKJV available once its license is recorded; choice saved per service; unlicensed translations cannot be selected. | Must | M1 |

## Live scripture detection

| ID | Story | Acceptance criteria | Priority | Milestone |
| --- | --- | --- | --- | --- |
| US-10 | As an operator, I want to see the live transcript of the sermon, so that I can tell what the app is hearing. | Transcript updates at least every second while speech is present; audio level meter visible. | Must | M2 |
| US-11 | As an operator, I want spoken references like "John three sixteen" to appear as cards, so that I can send them live with one click. | Card shows reference, verse preview and confidence within 2.5 s of the end of the reference words (p90) on the target laptop, even when the citation is mid-sentence; an early card is marked provisional until confirmed. | Must | M3 |
| US-12 | As an operator, I want "verse eighteen" or "the next verse" to resolve to the current chapter, so that the preacher does not have to repeat the book. | Context-resolved cards show the full reference and a "from context" marker. | Must | M3 |
| US-13 | As an operator, I want to lock the current passage, so that stray numbers do not change the context. | Lock persists until I release it or choose another passage; lock state visible. | Should | M3 |
| US-14 | As an operator, I want to dismiss a wrong card, so that the queue stays clean. | Dismissed cards disappear and the same verse is not re-suggested for 60 s. | Must | M3 |
| US-15 | As an operator, I want to preview a verse before it goes live, so that I can check it first. | Preview pane shows exactly what the output will show, with the active theme. | Must | M3 |
| US-16 | As an operator, I want an optional auto-send for high-confidence spoken references, so that I can run a service alone. | Off by default; only confirmed explicit references at or above the calibrated threshold (default 0.9) auto-send; provisional cards never do; an undo key returns to the previous screen. | Should | M3 |
| US-17 | As an operator, I want paraphrased verses ("God so loved the world") suggested, so that unquoted references still reach the screen. | Paraphrase cards are marked as such; never auto-sent; shown only after the precision gate passes. | Should | M7 |
| US-18 | As a preacher, I want multi-verse ranges ("verses sixteen to eighteen") shown across pages, so that long readings fit the screen. | Range split into pages that fit the theme; operator steps pages with arrow keys. | Must | M3 |
| US-19 | As an operator, I want verse detection to listen only during the sermon and scripture readings, so that songs and announcements do not fill the queue or replace lyrics on screen. | Cards appear only while a sermon or scripture item is current, or when I switch listening on by hand; auto-send never fires outside a sermon item; the listening state is visible. | Must | M3 |

## Songs and lyrics

| ID | Story | Acceptance criteria | Priority | Milestone |
| --- | --- | --- | --- | --- |
| US-20 | As a worship leader, I want to paste a whole song and have it split into sections and lines, so that entering lyrics is fast. | Blank lines split sections; labels like "Chorus", "V1" and "Nnyeso" detected; editable before save; editing a song keeps older revisions so past services still replay. | Must | M4b |
| US-21 | As an operator, I want to set a song's arrangement (V1 C V2 C B C), so that repeats are shown in order. | Arrangement editor with drag; default arrangement is the order entered. | Must | M4b |
| US-22 | As an operator, I want to step through lyrics with arrow keys and jump to sections with hotkeys, so that I can run songs by hand. | Arrow keys move one slide; V1, C, B hotkeys jump; works without speech recognition. | Must | M4b |
| US-23 | As an operator, I want the app to follow the singers and advance lines, so that I can focus on other cues. | Follower advances within one line of the singers in most of the test set; any manual move overrides it at once. | Should | M8 |
| US-24 | As a worship leader, I want Twi songs in Asante, Akuapem and Fante to be recognised and followed, so that Twi worship gets the same support as English. | Only built if the M0c test passes; song identified and followed to the agreed threshold; spelling variants (ɛ/e, ɔ/o, no tone marks) still match. | Could | M9 |
| US-25 | As an operator, I want the app to suggest which song is being sung when none is selected, so that a spontaneous song still gets lyrics. | Song suggestion card appears; operator confirms before anything goes live. | Could | M8 |

## Output and display

| ID | Story | Acceptance criteria | Priority | Milestone |
| --- | --- | --- | --- | --- |
| US-30 | As a tech lead, I want to choose which display shows the main output, so that the projector shows the right window. | Display picker lists connected screens; choice remembered; output moves if a display is unplugged and replugged. | Must | M1 |
| US-31 | As an operator, I want blackout and clear-text buttons, so that I can hide the screen instantly. | One key each; takes effect within 100 ms, even while detection, a backup or an import is running; a verse sent just before never flashes back after blackout. | Must | M4 |
| US-32 | As an operator, I want to choose and edit themes, so that text is readable in our room. | Three built-in themes; font, size, colours, background and text box editable with live preview; the editor warns when a font lacks ɛ, ɔ or other characters in use; an attribution slot shows translation and song copyright lines. | Must | M4 |
| US-33 | As a preacher, I want a stage display with the next line, a countdown and the clock, so that I can keep time. | Stage output on a second display shows current item, next item, timer and clock. | Should | M5 |
| US-34 | As an operator, I want countdown and count-up timers, so that sermon and pre-service times are visible. | Start, pause, reset; timer appears on stage output; colour change when time runs out. | Should | M5 |
| US-35 | As a tech lead, I want the output as a vMix browser input, so that the YouTube livestream shows the same text. | URL works as a vMix Web Browser input (and in OBS); transparent background option; stays in sync with main output. | Should | M6 |
| US-36 | As a tech lead, I want an NDI output, so that a vision mixer can take the graphics. | NDI source visible on the network; 30 fps for a full service. | Could | M10 |

## Setup and reliability

| ID | Story | Acceptance criteria | Priority | Milestone |
| --- | --- | --- | --- | --- |
| US-40 | As a tech lead, I want a Windows installer that works on our 8 GB laptop, so that setup needs no developer. | Per-user installer (signed once a certificate is available); first run downloads models with progress; runs on Windows 10/11 x64. | Must | M1 |
| US-41 | As a tech lead, I want to pick the audio input and see its level, so that I know the app hears the sermon. | Input list from Windows devices; level meter; test recording button. | Must | M2 |
| US-42 | As a tech lead, I want the app to keep working if the internet drops, so that the service is not interrupted. | All Phase 1 features work offline; cloud features show "offline" and fall back. | Must | M2 |
| US-43 | As an operator, I want a warning when transcription falls behind, so that I can switch to a smaller model or the cloud. | Warning when real-time factor stays above 0.8 for 30 s; one-click switch. | Should | M2 |
| US-44 | As a tech lead, I want the app to recover from a crash of the speech engine without closing windows, so that the screen stays up. | ASR sidecar restarts automatically; outputs unaffected; event logged. | Must | M2 |
| US-45 | As a tech lead, I want to back up and restore all content, so that a laptop failure does not lose our songs. | One-click backup to a single file that includes images and videos; restore on another machine shows the same plans, songs and media; backup and restore are refused during a service and never slow the screen. | Should | M4 |
| US-46 | As an operator, I want to resume the service after the app or laptop restarts, so that the congregation sees the screen come back where we were. | After any restart, "Resume service" restores the live item, plan position, timers and passage context; every output shows it again within 10 s; outputs keep their last picture if the app loses contact with them. | Must | M4 |
| US-47 | As a tech lead, I want an in-service mode, so that Windows does not sleep, update or show pop-ups on the projector. | Display sleep and screen saver blocked; auto-update paused; warning if a Windows restart is pending; reminder to turn on Do Not Disturb; cursor hidden on outputs. | Should | M4 |
| US-48 | As a tech lead, I want the stream link to work only for our own setup, so that other web pages on the laptop cannot control the screen. | The stream URL carries a private token; requests without it, or from another web page, are refused. | Should | M6 |

## After the service

| ID | Story | Acceptance criteria | Priority | Milestone |
| --- | --- | --- | --- | --- |
| US-50 | As a preacher, I want slides generated from my sermon notes, so that I spend less time building decks. | Paste notes, get an editable slide deck; nothing goes live without review. | Could | M11 |
| US-51 | As a preacher, I want Greek and Hebrew word lookups for a verse, so that I can show word studies. | Strong's lookup from any verse word; shows lemma and gloss. | Could | M11 |
| US-52 | As an operator, I want to review and publish the sermon record after the service, so that members can revisit it. | Review screen shows title, transcript and verses shown; publish sends to the church's Supabase project. | Could | M12 |
| US-53 | As a member, I want to open past sermons in the companion app, so that I can reread the verses. | List of published sermons; each shows verses and transcript; works on a phone browser. | Could | M12 |

---

[← 11-risks-and-open-questions.md](11-risks-and-open-questions.md) · [Index](README.md) · [13-technical-requirements.md →](13-technical-requirements.md)
