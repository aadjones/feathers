# Abstract Streak Patterns

This project generates dynamic streak patterns with varying hues, brightness, and shapes. The streaks form abstract compositions, blending curves and oscillating sizes for an organic, flowing effect.

## Features

- **Dynamic Streaks**: Uses Bézier curves to create streaks with varying control points, oscillations, and gradients.
- **Organic Variation**: Streaks adjust in size, stretch, and color dynamically to produce natural, artistic randomness.
- **Transformations**: Layers of streaks are randomly rotated, scaled, and translated for added complexity.
- **Interactive Parameters**: Adjust streak properties like density, hue, and oscillation within the code.

## How It Works

1. **Streak Creation**: Bézier curves define each streak, with dynamic control and end points influenced by oscillatory patterns.
2. **Color Mapping**: Hue and brightness are modulated based on vertical position and phase cycles, creating gradients and vibrant effects.
3. **Layered Transformations**: The canvas undergoes random transformations (rotation, scaling, translation) between layers of streaks.

## Getting Started

1. Open the project in a p5.js-compatible environment.
2. Run the code to generate a static composition of streak patterns.
3. Refresh the sketch or modify parameters to explore different variations.

## Dependencies

- [p5.js](https://p5js.org/)

## Example Output

*(Include an example screenshot or description of the generated visuals here.)*

## Notes

- The sketch generates static compositions, suitable for saving as digital art pieces.
- Adjust parameters such as `numStreaks`, `controlXOffset`, `controlYOffset`, etc., in the code to customize the visuals.

## Credits

This sketch was created as part of an exploration into abstract generative art using p5.js.
