---
"@uberscene/kit": minor
"@uberscene/sdk": minor
"@uberscene/graphics": minor
---

A 3D scene's lights are stage data: an entry with a `type` of `ambient`, `directional`, `point` or `spot` in a scene file's `stage` is a light the engine makes and poses on every frame, so its `color`, `intensity`, `position`, `lookAt`, `distance`, `decay`, `angle` and `penumbra` take constants or keys like any other channel (colour keys blend through OKLab), and `editStage` writes them. The kit exports `LIGHT_TYPES`, `LIGHT_SCHEMAS`, `isLightEntry` and `lightProblems`; the resolver reports a light's unknown type, a channel its type does not take, a value of the wrong shape, a keyed type or a light named `camera` on the clip. The crossing example's sun and fill moved into its stage, with the sun keyed to warm and dim over the shot.
