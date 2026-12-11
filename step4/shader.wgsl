@group(0) @binding(0) var image: texture_2d<f32>;
@group(0) @binding(1) var imageSampler: sampler;
struct Params { scale: f32, velocity: f32 };
@group(0) @binding(2) var<uniform> params: Params;
struct VertexOutput { @builtin(position) position: vec4f, @location(0) uv: vec2f };
@vertex fn vertex(@builtin(vertex_index) i: u32) -> VertexOutput {
  let positions = array<vec2f, 3>(vec2f(-1., -1.), vec2f(3., -1.), vec2f(-1., 3.));
  let p = positions[i];
  var out: VertexOutput;
  out.position = vec4f(p, 0., 1.);
  out.uv = vec2f((p.x + 1.) * .5, (1. - p.y) * .5);
  return out;
}
@fragment fn copy(in: VertexOutput) -> @location(0) vec4f {
  // Convert scroll speed into a blur width, up to 36 CSS pixels.
  let distance = clamp(params.velocity * 0.015, -36., 36.) * params.scale;
  let pixel = 1. / f32(textureDimensions(image).y);
  var color = vec4f(0.);
  for (var i = 0; i < 17; i++) {
    // Positive scrollTop moves the content up, so its trail lies below it.
    let offset = -f32(i) / 16. * distance * pixel;
    color += textureSampleLevel(image, imageSampler, in.uv + vec2f(0., offset), 0.);
  }
  return color / 17.;
}
