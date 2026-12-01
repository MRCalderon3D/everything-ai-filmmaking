"""Materials: Principled BSDF builders with procedural variation.

Shader nodes are found by type, never by (localized) name.
"""
import bpy


def _norm(name):
    return "".join(ch for ch in name.lower() if ch.isalnum())


def bsdf(mat):
    """The material's Principled BSDF node."""
    return next(n for n in mat.node_tree.nodes if n.type == "BSDF_PRINCIPLED")


def socket(node, loose_name):
    """Input socket by loose name: 'base_color', 'Base Color', 'ior' all work."""
    want = _norm(loose_name)
    for s in node.inputs:
        if _norm(s.name) == want or _norm(s.identifier) == want:
            return s
    raise KeyError(f"{node.name} has no input like {loose_name!r}")


def _set(sock, value):
    if hasattr(sock.default_value, "__len__") and not hasattr(value, "__len__"):
        value = [value] * len(sock.default_value)
    if hasattr(sock.default_value, "__len__") and len(value) == 3 and len(sock.default_value) == 4:
        value = (*value, 1.0)
    sock.default_value = value


def principled(name, **inputs):
    """New material whose Principled BSDF inputs are set by loose names."""
    mat = bpy.data.materials.new(name)
    if hasattr(mat, "use_nodes") and not mat.node_tree:
        mat.use_nodes = True
    node = bsdf(mat)
    for key, value in inputs.items():
        _set(socket(node, key), value)
    return mat


def add_noise_variation(mat, input_name, scale=8.0, amount=0.15, detail=6.0, coords="Object"):
    """Drive an input with value * (1 +/- amount) from a noise texture so it never reads flat."""
    nt = mat.node_tree
    node = bsdf(mat)
    sock = socket(node, input_name)
    coord = nt.nodes.new("ShaderNodeTexCoord")
    noise = nt.nodes.new("ShaderNodeTexNoise")
    noise.inputs["Scale"].default_value = scale
    noise.inputs["Detail"].default_value = detail
    nt.links.new(coord.outputs[coords], noise.inputs["Vector"])
    remap = nt.nodes.new("ShaderNodeMapRange")
    remap.inputs["To Min"].default_value = 1.0 - amount
    remap.inputs["To Max"].default_value = 1.0 + amount
    nt.links.new(noise.outputs["Fac"], remap.inputs["Value"])
    if sock.type == "RGBA":
        mix = nt.nodes.new("ShaderNodeMix")
        mix.data_type = "RGBA"
        mix.blend_type = "MULTIPLY"
        mix.inputs["Factor"].default_value = 1.0
        mix.inputs[6].default_value = sock.default_value  # A (color)
        nt.links.new(remap.outputs["Result"], mix.inputs[7])  # B (color) from grey value
        nt.links.new(mix.outputs[2], sock)
    else:
        mul = nt.nodes.new("ShaderNodeMath")
        mul.operation = "MULTIPLY"
        mul.inputs[0].default_value = sock.default_value
        nt.links.new(remap.outputs["Result"], mul.inputs[1])
        nt.links.new(mul.outputs[0], sock)
    return noise


def wax(name, base_rgb, sss_radius_rgb, sss_scale, roughness=0.4, variation=0.2):
    """Candle-wax look: random-walk subsurface, soft specular, varied roughness and tint."""
    mat = principled(name, base_color=base_rgb, roughness=roughness,
                     subsurface_weight=1.0, subsurface_radius=sss_radius_rgb,
                     subsurface_scale=sss_scale, ior=1.44)
    node = bsdf(mat)
    if hasattr(node, "subsurface_method"):
        node.subsurface_method = "RANDOM_WALK"
    add_noise_variation(mat, "roughness", scale=40.0, amount=variation)
    add_noise_variation(mat, "base_color", scale=6.0, amount=variation * 0.25)
    return mat


def emissive(name, rgb, strength):
    """Black base with emission: flames, glowing filaments."""
    return principled(name, base_color=(0.0, 0.0, 0.0), emission_color=rgb, emission_strength=strength)
