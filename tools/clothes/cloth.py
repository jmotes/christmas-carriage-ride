"""
Makes clothes in Blender: loose shells around a body, draped by simulating the cloth while the body moves into its
pose. Blender works in meters with z up and the figure facing -y; `to_blender` and `from_blender` convert.
"""

import bmesh
import bpy
import numpy as np

DIRECTIONS = 72


def to_blender(points):
    points = np.asarray(points, float)
    return np.stack([points[..., 0], -points[..., 2], points[..., 1]], axis=-1) / 100


def from_blender(points):
    points = np.asarray(points, float)
    return np.stack([points[..., 0], points[..., 2], -points[..., 1]], axis=-1) * 100


def log(*words):
    print("[clothes]", *words, flush=True)


def select(*things):
    bpy.ops.object.select_all(action="DESELECT")
    for thing in things:
        thing.select_set(True)
    bpy.context.view_layer.objects.active = things[-1]


def make_mesh(name, points, faces):
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata([tuple(point) for point in points], [], [tuple(int(i) for i in face) for face in faces])
    mesh.update()
    thing = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(thing)
    return thing


def points_of(thing):
    points = np.empty(len(thing.data.vertices) * 3)
    thing.data.vertices.foreach_get("co", points)
    return points.reshape(-1, 3)


def apply_modifiers(thing):
    select(thing)
    bpy.ops.object.convert(target="MESH")


# --- Shells ---


def hull_radii(flat, padding):
    """
    How far the convex outline of some 2D points reaches in each direction from the origin.
    """
    angles = np.arange(DIRECTIONS) / DIRECTIONS * 2 * np.pi
    unit = np.stack([np.cos(angles), np.sin(angles)], axis=1)
    support = (flat @ unit.T).max(axis=0) + padding
    facing = unit @ unit.T
    reach = np.where(facing > 0.05, support[None, :] / np.maximum(facing, 0.05), np.inf)
    return reach.min(axis=1)


def smooth_rows(rows, times):
    rows = rows.copy()
    for _ in range(times):
        rows[1:-1] = (rows[:-2] + 2 * rows[1:-1] + rows[2:]) / 4
    return rows


def closed_loft(name, rings):
    """
    A closed solid through a stack of rings with as many points each.
    """
    rings = np.asarray(rings)
    rows, count = rings.shape[:2]
    points = list(rings.reshape(-1, 3)) + [rings[0].mean(axis=0), rings[-1].mean(axis=0)]
    faces = []
    for row in range(rows - 1):
        for k in range(count):
            after = (k + 1) % count
            faces.append((row * count + k, row * count + after, (row + 1) * count + after, (row + 1) * count + k))
    for k in range(count):
        after = (k + 1) % count
        faces.append((rows * count, after, k))
        faces.append((rows * count + 1, (rows - 1) * count + k, (rows - 1) * count + after))
    solid = make_mesh(name, points, faces)
    fix_normals(solid)
    return solid


def fix_normals(thing):
    work = bmesh.new()
    work.from_mesh(thing.data)
    bmesh.ops.recalc_face_normals(work, faces=work.faces)
    work.to_mesh(thing.data)
    work.free()


def trunk_rings(skin, heights, padding, smoothing=3):
    """
    Loops of cloth around the trunk, one at each height; `padding(z)` is how loose it hangs there.
    """
    centers, radii = [], []
    for z in heights:
        near = skin[abs(skin[:, 2] - z) < 0.025]
        center = np.array([0, (near[:, 1].min() + near[:, 1].max()) / 2])
        centers.append(center)
        radii.append(hull_radii(near[:, :2] - center, padding(z)))
    centers, radii = smooth_rows(np.array(centers), smoothing), smooth_rows(np.array(radii), smoothing)
    return rings_from(centers, radii, heights)


def rings_from(centers, radii, heights):
    angles = np.arange(DIRECTIONS) / DIRECTIONS * 2 * np.pi
    rings = np.empty((len(heights), DIRECTIONS, 3))
    rings[:, :, 0] = centers[:, None, 0] + np.cos(angles) * radii
    rings[:, :, 1] = centers[:, None, 1] + np.sin(angles) * radii
    rings[:, :, 2] = np.asarray(heights)[:, None]
    return rings


def limb_rings(skin, joints, padding, spacing=0.015):
    """
    Loops around a limb that runs through `joints`. `padding(share)` is how loose the cloth is along the way.
    """
    joints = np.asarray(joints)
    lengths = np.linalg.norm(np.diff(joints, axis=0), axis=1)
    total = lengths.sum()
    marks = np.concatenate([[0], np.cumsum(lengths)]) / total
    shares = np.linspace(0, 1, int(total / spacing))
    middles = np.stack([np.interp(shares, marks, joints[:, axis]) for axis in range(3)], axis=1)
    middles = smooth_rows(middles, 6)
    radii = []
    for i, middle in enumerate(middles):
        along = middles[min(i + 1, len(middles) - 1)] - middles[max(i - 1, 0)]
        along /= np.linalg.norm(along)
        offset = skin - middle
        near = offset[(abs(offset @ along) < 0.015) & (np.linalg.norm(offset, axis=1) < 0.12)]
        across = near - np.outer(near @ along, along)
        radii.append(np.percentile(np.linalg.norm(across, axis=1), 92) if len(near) > 3 else np.nan)
    radii = np.array(radii)
    known = ~np.isnan(radii)
    radii = np.interp(shares, shares[known], radii[known])
    radii = smooth_rows(radii[:, None], 4)[:, 0] + np.array([padding(share) for share in shares])
    rings = []
    for i, middle in enumerate(middles):
        along = middles[min(i + 1, len(middles) - 1)] - middles[max(i - 1, 0)]
        along /= np.linalg.norm(along)
        side = np.cross(along, (0, 1, 0))
        side /= np.linalg.norm(side)
        up = np.cross(side, along)
        angles = np.arange(DIRECTIONS) / DIRECTIONS * 2 * np.pi
        rings.append(middle + radii[i] * (np.outer(np.cos(angles), side) + np.outer(np.sin(angles), up)))
    return np.array(rings)


def shell_from(solids, voxel, smoothing=6):
    """
    Melts closed solids into one even mesh.
    """
    select(*solids)
    if len(solids) > 1:
        bpy.ops.object.join()
    shell = bpy.context.object
    shell.data.remesh_voxel_size = voxel
    shell.data.remesh_voxel_adaptivity = 0
    bpy.ops.object.voxel_remesh()
    smooth = shell.modifiers.new("smooth", "SMOOTH")
    smooth.iterations = smoothing
    apply_modifiers(shell)
    return shell


def cut_off(shell, place, normal):
    """
    Cuts the shell along a plane and removes the side that `normal` points to. Only the nearest piece is touched
    when `place` has a third item, the reach of the cut.
    """
    place, normal = np.asarray(place, float), np.asarray(normal, float)
    return cut_near(shell, place, normal, np.inf)


def cut_near(shell, place, normal, reach):
    place, normal = np.asarray(place, float), np.asarray(normal, float)
    normal = normal / np.linalg.norm(normal)
    work = bmesh.new()
    work.from_mesh(shell.data)

    def close(face):
        return np.linalg.norm(np.array(face.calc_center_median()) - place) < reach

    faces = [face for face in work.faces if close(face)]
    edges = {edge for face in faces for edge in face.edges}
    corners = {corner for face in faces for corner in face.verts}
    bmesh.ops.bisect_plane(work, geom=[*corners, *edges, *faces], plane_co=place, plane_no=normal, dist=1e-4)
    gone = [
        face
        for face in work.faces
        if close(face) and (np.array(face.calc_center_median()) - place) @ normal > 0
    ]
    bmesh.ops.delete(work, geom=gone, context="FACES")
    weld_slivers(work)
    work.to_mesh(shell.data)
    work.free()


def weld_slivers(work, seam=()):
    """
    Pulls points that lie very close to a fresh cut onto it: tiny triangles there would make the cloth curl.
    """
    on_cut = {end for edge in seam if edge.is_valid for end in edge.verts}
    on_cut |= {end for edge in work.edges if edge.is_boundary for end in edge.verts}
    lengths = [edge.calc_length() for edge in work.edges]
    shortest = np.median(lengths) * 0.45
    target = {}
    for corner in on_cut:
        for edge in corner.link_edges:
            other = edge.other_vert(corner)
            if edge.calc_length() < shortest and other not in on_cut and other not in target:
                target[other] = corner
    bmesh.ops.weld_verts(work, targetmap=target)
    # Neighbors along the cut itself
    along = [edge for edge in work.edges if edge.calc_length() < shortest and all(end in on_cut for end in edge.verts)]
    bmesh.ops.collapse(work, edges=along)


def slit(shell, x, is_there):
    """
    Opens the cloth along the plane at `x`, wherever `is_there(place)`.
    """
    work = bmesh.new()
    work.from_mesh(shell.data)
    faces = [face for face in work.faces if is_there(face.calc_center_median())]
    edges = {edge for face in faces for edge in face.edges}
    corners = {corner for face in faces for corner in face.verts}
    found = bmesh.ops.bisect_plane(
        work, geom=[*corners, *edges, *faces], plane_co=(x, 0, 0), plane_no=(1, 0, 0), dist=1e-4
    )
    seam = [part for part in found["geom_cut"] if isinstance(part, bmesh.types.BMEdge)]
    weld_slivers(work, seam)
    seam = [edge for edge in work.edges if is_there(edge.verts[0].co) and all(abs(end.co.x - x) < 2e-4 for end in edge.verts)]
    bmesh.ops.split_edges(work, edges=seam)
    work.to_mesh(shell.data)
    work.free()


# --- Following the skin ---


def nearest_weights(points, skin_points, joints, weights, bone_count, neighbors=8):
    """
    How much each bone pulls on `points`, taken from the nearest skin. One row per point, one column per bone.
    """
    full = np.zeros((len(skin_points), bone_count))
    np.put_along_axis(full, joints, 0, axis=1)
    for k in range(joints.shape[1]):
        full[np.arange(len(joints)), joints[:, k]] += weights[:, k]
    result = np.empty((len(points), bone_count))
    for start in range(0, len(points), 2000):
        some = points[start : start + 2000]
        distance = np.linalg.norm(some[:, None] - skin_points[None], axis=2)
        nearest = np.argpartition(distance, neighbors, axis=1)[:, :neighbors]
        closeness = 1 / (np.take_along_axis(distance, nearest, axis=1) + 0.01) ** 2
        closeness /= closeness.sum(axis=1, keepdims=True)
        result[start : start + 2000] = np.einsum("pn,pnb->pb", closeness, full[nearest])
    return result


def neighbors_of(thing):
    edges = np.empty(len(thing.data.edges) * 2, int)
    thing.data.edges.foreach_get("vertices", edges)
    return edges.reshape(-1, 2)


def spread(values, edges, times):
    """
    Evens out values given per point with those of the points next to them.
    """
    count = np.bincount(edges.ravel(), minlength=len(values)).astype(float)
    for _ in range(times):
        total = np.zeros_like(values)
        np.add.at(total, edges[:, 0], values[edges[:, 1]])
        np.add.at(total, edges[:, 1], values[edges[:, 0]])
        shape = (-1,) + (1,) * (values.ndim - 1)
        values = (values + total / np.maximum(count, 1).reshape(shape)) / 2
    return values


def strongest_four(weights):
    joints = np.argsort(-weights, axis=1)[:, :4]
    kept = np.take_along_axis(weights, joints, axis=1)
    return joints, kept / kept.sum(axis=1, keepdims=True)


# --- Simulation ---


def animate_through(thing, stages, first_frame, frames):
    """
    Moves a mesh through a list of shapes, evenly over `frames`.
    """
    thing.shape_key_add(name="start")
    for i, shape in enumerate(stages):
        key = thing.shape_key_add(name=f"stage{i}")
        key.data.foreach_set("co", np.asarray(shape, np.float32).ravel())
        for j in (i - 1, i, i + 1):
            if i == len(stages) - 1 and j == i + 1:
                continue
            key.value = 1.0 if j == i else 0.0
            key.keyframe_insert("value", frame=first_frame + (j + 1) * frames / len(stages))
    curves = thing.data.shape_keys.animation_data.action
    for layer in curves.layers:
        for strip in layer.strips:
            for bag in strip.channelbags:
                for curve in bag.fcurves:
                    for key in curve.keyframe_points:
                        key.interpolation = "LINEAR"


def make_solid(thing, gap=0.004, friction=12):
    thing.modifiers.new("solid", "COLLISION")
    thing.collision.thickness_outer = gap
    thing.collision.thickness_inner = 0.05
    thing.collision.cloth_friction = friction
    thing.collision.damping = 0.6


def drape(thing, frames, pins, *, mass=0.45, bending=6, stretch=40, extra=0.0, quality=8, own_gap=0.004, air=2.5, cut=None):
    """
    Lets the cloth fall for a number of frames and keeps the shape it ends in. `pins` holds a weight for each
    point: 1 follows the figure, 0 hangs free. `extra` is the share of cloth beyond what the shell measures.
    `cut` is the shape the cloth wants to have, if it is not the one it starts in.
    """
    group = thing.vertex_groups.new(name="pins")
    for i, pin in enumerate(pins):
        if pin > 0:
            group.add([i], float(pin), "REPLACE")
    cloth = thing.modifiers.new("cloth", "CLOTH")
    settings = cloth.settings
    settings.quality = quality
    settings.mass = mass
    settings.tension_stiffness = settings.compression_stiffness = stretch
    settings.shear_stiffness = stretch / 3
    settings.bending_stiffness = bending
    settings.tension_damping = settings.compression_damping = 15
    settings.shear_damping = 10
    settings.bending_damping = 1.5
    settings.air_damping = air
    settings.shrink_min = -extra
    settings.vertex_group_mass = "pins"
    if cut is not None:
        thing.shape_key_add(name="start")
        rest = thing.shape_key_add(name="cut")
        rest.data.foreach_set("co", np.asarray(cut, np.float32).ravel())
        settings.rest_shape_key = rest
    settings.pin_stiffness = 1
    collisions = cloth.collision_settings
    collisions.collision_quality = 4
    collisions.distance_min = 0.004
    collisions.use_self_collision = own_gap > 0
    collisions.self_distance_min = max(own_gap, 0.001)
    collisions.self_friction = 5
    cloth.point_cache.frame_start = 1
    cloth.point_cache.frame_end = frames
    scene = bpy.context.scene
    scene.frame_start, scene.frame_end = 1, frames
    for frame in range(1, frames + 1):
        scene.frame_set(frame)
    graph = bpy.context.evaluated_depsgraph_get()
    result = bpy.data.meshes.new_from_object(thing.evaluated_get(graph))
    settled = bpy.data.objects.new(thing.name + " draped", result)
    bpy.context.collection.objects.link(settled)
    thing.hide_render = True
    points = points_of(settled)
    log(thing.name, len(points), "points", points.min(axis=0).round(2), points.max(axis=0).round(2))
    return settled
