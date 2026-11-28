# Third-Party Open-Source Licenses & Notices

MedLedger Hybrid is licensed under the **Apache License, Version 2.0** (see [`LICENSE`](./LICENSE)).
The user interface incorporates and adapts selected self-contained components from the two UI libraries below, styled into MedLedger's calm "Dose" healthcare palette. Each component retains its original copyright notice and license terms.

---

## 1. AffectUI (React Components — MIT License)

- **Repository:** https://github.com/flohoeller/affectui
- **Components Adapted (`web/src/components/affectui/`):** `Button` (`button-clean.tsx`), `Badge` (`badge-clean.tsx`), `Card` (`card-clean.tsx`), `Switch` (`switch-clean.tsx`), `SegmentedControl` (`segmented-control-clean.tsx`), `NumberTicker` (`number-ticker.tsx`), `ThinkingLoader` (`thinking-loader-clean.tsx`), `ToolCallCard` (`tool-call-card-clean.tsx`), `ProgressTracker` (`progress-tracker-clean.tsx`)
- **License:** MIT License

```text
MIT License

Copyright (c) 2026 Florian Höller (adfects)

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

---

## 2. SwiftPieces (SwiftUI Components — MIT + Commons Clause License Condition v1.0)

- **Repository:** https://github.com/Saivion/SwiftPieces
- **Components Adapted (`ios/MedLedgerHybrid/Views/SwiftPieces/`):** `MotionCard.swift`, `GlassSegments.swift`, `ElasticButton.swift`, `Odometer.swift`, `StatusMorph.swift`, `LiquidSwitch.swift`, `LiveStat.swift`, `SwipeActionRow.swift`, `StatusTimeline.swift`, `GlassSurface.swift`
- **License:** MIT + Commons Clause License Condition v1.0 *(used strictly as part of the MedLedger Hybrid application, in full compliance with the Commons Clause restriction against standalone component redistribution)*

```text
MIT + Commons Clause License Condition v1.0

Copyright (c) 2026 Saivion Hayes

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

## Commons Clause Restriction

You may use this Software, including for any commercial purpose, **so long as
you do not sell, sublicense, or redistribute the components themselves, whether
alone, in a bundle, or as a ported version.**

## No Warranty

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```
