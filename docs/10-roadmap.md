# Roadmap and milestones

Work starts with two spikes that decide whether the rest holds up, then ships in small milestones that each end with something usable in a real service. Each milestone names the packages it touches, so work can run in parallel without collisions.

```mermaid
flowchart LR
  P0[Phase 0: spikes<br/>M0a Reference parser<br/>M0b Transcription<br/>M0c Twi recordings]
  G1{Spikes pass<br/>parser 95%+, RTF < 0.5 with full app}
  P1[Phase 1: MVP<br/>M1 Skeleton<br/>M2 Live transcript<br/>M3 Detection + queue<br/>M4 Themes<br/>M4b Manual songs]
  G2{MVP in real use<br/>one full service run live}
  P2[Phase 2<br/>M5 Stage + timers<br/>M6 vMix stream output<br/>M7 Paraphrases]
  G3{Phase 2 in use<br/>stage and vMix stream used live}
  P3[Phase 3<br/>M8 English lyrics<br/>M9 Twi path, if go<br/>M10 NDI<br/>M11 AI slides, lexicon<br/>M12 Companion app]
  P0 --> G1 --> P1 --> G2 --> P2 --> G3 --> P3
```

Phase 1 alone delivers most of the value, and with M4b the church can retire its current presentation tool; Phase 3 items are independent and can be reordered once the MVP is in use.

**Phase 0: spikes**

1. **M0a Reference parser spike** (`scripture/ref`, `test-fixtures`). Parser plus 300-phrase list. Exit: 95%+ of phrases parse correctly; parser runs in under 5 ms per segment.
2. **M0b Transcription spike** (`sidecars/asr-server`, `tools/eval`). whisper.cpp (tuned `audio_ctx`), a streaming model through sherpa-onnx (for example Moonshine or a streaming Zipformer) and, if needed, a split partials/finals setup, on recorded sermons on the reference laptop; Deepgram on the same audio as a baseline. Exit: real-time factor under 0.5 with partials on and the full app running, WER measured, and p90 latency from the end of the reference words under 2.5 s. Sermons are primarily in English (confirmed), so English models are enough here. The spike also counts false citations on worship audio with the book-name prompt on and off.
3. **M0c Twi recording test** (Asante, Akuapem and Fante worship) (runs in parallel, see the go/no-go list). Exit: a build or no-build decision for the Twi path.

**Phase 1: MVP**

4. **M1 Skeleton** (`contracts`, `kernel`, `store`, `apps/desktop`). Monorepo, bus, console window, one output window, KJV, WEB and BSB imported. Exit: operator can search a verse and send it live by hand.
5. **M2 Live transcript** (`asr`, `sidecars/asr-server`). Sidecar with `AudioSource` wired, transcript panel, input picker, level meter, latency meter. Exit: 60 minutes running without memory growth.
6. **M3 Detection and queue** (`scripture/ref`, `service/queue`, `service`). Provisional and confirmed cards, preview, Go, dismiss, context lock. Exit: precision, recall, provisional-precision and worship false-citation gates met on the whole labelled corpus, and one real service run in shadow mode (not on screen) as a sanity check.
7. **M4 Themes and polish** (`output`, `service`). Three built-in themes, theme editor, blackout and clear, crash resume, in-service mode, backup with media. Exit: used live for a full service.
8. **M4b Manual songs** (`lyrics/core`, `tools/song-import`, `store`). Paste a song, sections, arrangement, arrow keys and section hotkeys, no following (US-20, US-21, US-22). Exit: a full service runs songs and verses from this app alone.

**Phase 2**

9. **M5 Stage display and timers** (`service`, `output`). Exit: stage output shows next line, timer and clock on a second display.
10. **M6 vMix stream output** (`integrations/vmix`). Exit: vMix shows the output as a browser input keyed over the camera shots during a real livestream.
11. **M7 Paraphrase detection** (`scripture/semantic`). Exit: precision 90%+ on the labelled corpus before cards are shown to operators.

**Phase 3**

12. **M8 English lyric following** (`lyrics/core`). Builds on the M4b song library. Exit: correct line shown within one line of the singers in most of a test set.
13. **M9 Twi path** (`lyrics/twi`, Twi engines in `asr`), only if M0c said build. Exit: the threshold agreed at M0c.
14. **M10 NDI** (`integrations/ndi`; re-check NDI library options first). Exit: a stable 30 fps feed into a vision mixer for a full service.
15. **M11 AI slides and lexicon** (`llm`, lexicon data). Exit: slides from sermon notes need only light edits.
16. **M12 Companion app** (`sync-supabase`, `apps/companion`), for this church only. Exit: a reviewed sermon is visible to members within an hour of the service.

**Later:** macOS build (signing, notarization, CoreAudio capture), once the Windows app has run real services.

---

[← 09-testing.md](09-testing.md) · [Index](README.md) · [11-risks-and-open-questions.md →](11-risks-and-open-questions.md)
