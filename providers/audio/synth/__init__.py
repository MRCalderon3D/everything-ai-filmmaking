"""synth: local score and sound-effect synthesis for the everything-ai-filmmaking scaffold.

Runs inside Blender's bundled Python (numpy only, no other installs):
  wavio     RIFF/WAVE read (PCM 8/16/24/32, IEEE float) and write (PCM 16/24)
  dsp       filters, envelopes, noise, resampling, convolution reverb
  sampler   filename-pattern sample maps and pitched note rendering
  score     score-as-data (schemas/score.schema.json) -> per-instrument stems
  sfx       synthesized sound-effect recipes (no recorded effects)
  loudness  ITU-R BS.1770-4 integrated loudness and 4x-oversampled true peak
  mix       stem summing, loudness normalization, true-peak limiting
"""

__version__ = "0.1.0"
