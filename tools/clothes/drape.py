"""
Tailors winter clothes for the ride's people and drapes them with a cloth simulation.

    blender --background --python tools/clothes/drape.py -- [names…]
"""

import json
import sys
import time
from pathlib import Path

import bpy
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

sys.path.insert(0, str(Path(__file__).resolve().parent))

from cloth import *  # noqa: E402, F403
from figure import Figure, skin  # noqa: E402
from finish import *  # noqa: E402, F403

VOXEL = 0.018
MOVE_FRAMES = 36
STAGES = 9
LAP = 0.05  # how far past the middle a coat's front laps over, in meters
# Coats and capes skip checking the cloth against itself, by far the slowest part of the simulation
WOOL = {"mass": 1.2, "bending": 30, "stretch": 80, "own_gap": 0}
SETTLE_FRAMES = 55


def smoothstep(a, b, x):
    share = np.clip((x - a) / (b - a), 0, 1)
    return share * share * (3 - 2 * share)


class Dressing:
    """
    One figure with its pose, ready to be dressed.
    """

    def __init__(self, name, turns_for):
        bpy.ops.wm.read_factory_settings(use_empty=True)
        self.figure = figure = Figure(name)
        self.turns = turns_for(figure)
        self.moves = [figure.moves_between(self.turns, share) for share in np.linspace(0, 1, STAGES + 1)]
        body, head = figure.parts["body"], figure.parts["head"]
        self.joints = np.concatenate([body["joints"], head["joints"]])
        self.weights = np.concatenate([body["weights"], head["weights"]])
        self.bind = np.concatenate([body["points"], head["points"]])
        self.triangles = np.concatenate([body["triangles"], head["triangles"] + len(body["points"])])
        self.stages = [to_blender(skin(self.bind, self.joints, self.weights, moves)) for moves in self.moves]
        self.start = self.stages[0]
        strongest = self.joints[np.arange(len(self.joints)), self.weights.argmax(axis=1)]
        self.bone_names = np.array(figure.names)[strongest]
        self.bone_places = figure.bone_places({})
        self.posed_places = figure.bone_places(self.turns)
        self.height = self.start[:, 2].max()
        self.scale = self.height / 1.78

        # The model's triangles are too large to measure from their corners alone
        shown = self.triangles[~self.is_loose_hair()[self.triangles].any(axis=1)]
        corners = self.start[shown]
        steps = [(a / 5, b / 5) for a in range(6) for b in range(6 - a)]
        self.surface = np.concatenate([
            corners[:, 0] * a + corners[:, 1] * b + corners[:, 2] * (1 - a - b) for a, b in steps
        ])
        self.surface_bones = np.tile(self.bone_names[shown[:, 0]], len(steps))
        self.collider = self.make_dummy()
        self.follow(self.collider, self.cloth_weights(self.collider, slip_calves=False))
        make_solid(self.collider)

    def is_loose_hair(self):
        """
        Which points are hair hanging down behind the neck. Measured as part of the body it would make the clothes bulge.
        """
        neck = self.joint("Neck")
        in_head = np.arange(len(self.start)) >= len(self.figure.parts["body"]["points"])
        off_axis = np.linalg.norm(self.start[:, :2] - neck[:2], axis=1) > 0.085 * self.scale
        return in_head & off_axis & (self.start[:, 2] < neck[2] + 0.1 * self.scale)

    def make_dummy(self):
        """
        A smooth tailor's dummy in the figure's shape. The figures wear jackets of their own, whose open fronts and
        hems would catch the cloth.
        """
        scale = self.scale
        hip, neck = self.joint("Pelvis")[2], self.joint("Neck")[2]
        trunk = self.skin_where("Pelvis", "Spine", "Clavicle", "Neck", "Thigh")
        trunk = trunk[trunk[:, 2] < neck + 0.1 * scale]
        heights = np.arange(hip - 0.1 * scale, neck + 0.08 * scale, 0.015)
        solids = [closed_loft("dummy", trunk_rings(trunk, heights, lambda z: 0.0))]
        for side in "LR":
            arm = self.skin_where(f"{side}_UpperArm", f"{side}_Forearm", f"{side}_Hand")
            shoulder, elbow, wrist = (self.joint(f"{side}_{name}") for name in ("UpperArm", "Forearm", "Hand"))
            inside = shoulder + (self.joint(f"{side}_Clavicle") - shoulder) * 0.35
            beyond = wrist + (wrist - elbow) * 0.4
            solids.append(closed_loft("arm", limb_rings(arm, [inside, shoulder, elbow, wrist, beyond], lambda _: 0.0)))
            leg = self.skin_where(f"{side}_Thigh", f"{side}_Calf")
            hip_joint, knee, ankle = (self.joint(f"{side}_{name}") for name in ("Thigh", "Calf", "Foot"))
            solids.append(closed_loft("leg", limb_rings(leg, [hip_joint, knee, ankle], lambda _: 0.0)))
        return shell_from(solids, 0.016 * scale, smoothing=10)

    def joint(self, name):
        return to_blender(self.bone_places[self.figure.bone(name)][:3, 3])

    def skin_where(self, *parts):
        return self.surface[[any(part in name for part in parts) for name in self.surface_bones]]

    def cloth_weights(self, shell, thigh_slip=0.0, slip_calves=True):
        """
        How the bones pull on each point of a garment modeled around the starting pose.
        """
        skip = ("Finger", "Head", "Foot", "Toe")
        usable = np.array([not any(part in name for part in skip) for name in self.bone_names])
        weights = nearest_weights(
            points_of(shell), self.start[usable], self.joints[usable], self.weights[usable], len(self.figure.names)
        )
        for side in "LR":
            thigh, calf = self.figure.bone(f"{side}_Thigh"), self.figure.bone(f"{side}_Calf")
            if slip_calves:
                weights[:, thigh] += weights[:, calf]
                weights[:, calf] = 0
            weights[:, self.figure.bone("Pelvis")] += weights[:, thigh] * thigh_slip
            weights[:, thigh] *= 1 - thigh_slip
        return spread(weights, neighbors_of(shell), 12 if slip_calves else 4)

    def posed_weights(self, points):
        """
        How the bones pull on points that lie on the figure in its final pose.
        """
        usable = np.array([any(part in name for part in ("Spine", "Clavicle", "UpperArm")) for name in self.bone_names])
        return nearest_weights(
            points, self.stages[-1][usable], self.joints[usable], self.weights[usable], len(self.figure.names), 24
        )

    def follow(self, shell, weights):
        """
        Moves a garment along with the bones, as the simulation's guide.
        """
        joints, strongest = strongest_four(weights)
        start = from_blender(points_of(shell))
        # From the starting pose rather than the pose the skin was bound in
        undo = np.linalg.inv(self.moves[0])
        stages = [to_blender(skin(start, joints, strongest, moves @ undo)) for moves in self.moves[1:]]
        animate_through(shell, stages, 1, MOVE_FRAMES)


def make_coat_shell(dressing, hem, looseness, flare, is_open):
    scale = dressing.scale
    trunk = dressing.skin_where("Pelvis", "Spine", "Clavicle", "Neck", "Thigh", "Calf")
    hip, neck = dressing.joint("Pelvis")[2], dressing.joint("Neck")[2]
    trunk = trunk[trunk[:, 2] < neck + 0.1 * scale]

    def padding(z):
        below = np.clip((hip + 0.02 - z) / hip, 0, 1)
        return (looseness + below * flare * 1.6 + 0.008 * smoothstep(hip + 0.1, hip - 0.1, z)) * scale

    heights = np.arange(hem - 0.12, neck + 0.09 * scale, 0.015)
    solids = [closed_loft("trunk", trunk_rings(trunk, heights, padding))]
    for side in "LR":
        arm = dressing.skin_where(f"{side}_UpperArm", f"{side}_Forearm", f"{side}_Hand")
        shoulder, elbow, wrist = (dressing.joint(f"{side}_{name}") for name in ("UpperArm", "Forearm", "Hand"))
        inside = shoulder + (dressing.joint(f"{side}_Clavicle") - shoulder) * 0.35
        beyond = wrist + (wrist - elbow) * 0.5
        joints = [inside, shoulder, elbow, wrist, beyond]
        rings = limb_rings(arm, joints, lambda share: (0.005 + 0.02 * share) * scale)
        solids.append(closed_loft(f"sleeve {side}", rings))
    shell = shell_from(solids, VOXEL * scale)
    shell.name = "coat"

    cut_near(shell, (0, 0, hem), (0, 0, -1), np.inf)
    for side in "LR":
        elbow, wrist = dressing.joint(f"{side}_Forearm"), dressing.joint(f"{side}_Hand")
        cut_near(shell, wrist + (wrist - elbow) * 0.17, wrist - elbow, 0.16 * scale)
    throat = dressing.joint("Neck") + np.array([0, -0.01, 0.045]) * scale
    cut_near(shell, throat, (0, -0.2, 1), 0.13 * scale)
    if not is_open:
        return shell
    opening = hip - 0.12 * scale
    slit(shell, LAP * scale, lambda place: place.z < opening and place.y < 0)
    slit(shell, 0, lambda place: place.z < hip - 0.15 * scale and place.y > 0)
    return shell


def drape_coat(dressing, hem, *, looseness=0.02, flare=0.06, thigh_slip=0.15, wool=WOOL, tucked_in=False, is_open=False):
    shell = make_coat_shell(dressing, hem, looseness, flare, is_open)
    weights = dressing.cloth_weights(shell, thigh_slip)
    points = points_of(shell)
    garment = Garment("coat", points, weights)
    garment.tucked_in = garment.braided = tucked_in
    dressing.follow(shell, weights)
    neck = dressing.joint("Neck")[2]
    pins = smoothstep(neck - 0.03, neck + 0.02, points[:, 2])
    garment.sleeve = np.full(len(points), -1.0)  # meters above the cuff's edge
    for side in "LR":
        elbow, wrist = dressing.joint(f"{side}_Forearm"), dressing.joint(f"{side}_Hand")
        forearm = np.linalg.norm(wrist - elbow)
        along = (points - wrist) @ ((wrist - elbow) / forearm)
        off_axis = np.linalg.norm(points - wrist - np.outer(along, (wrist - elbow) / forearm), axis=1)
        near = (off_axis < 0.11 * dressing.scale) & (along > -0.2 * dressing.scale)
        garment.sleeve = np.where(near, forearm * 0.17 - along, garment.sleeve)
        pins = np.maximum(pins, near * smoothstep(-0.03, 0.02, along) * 0.25)
    if tucked_in:
        pins = np.maximum(pins, smoothstep(hem + 0.05, hem + 0.02, points[:, 2]))
    garment.settle(drape(shell, MOVE_FRAMES + SETTLE_FRAMES, pins, **wool))
    return garment


def drape_skirt(dressing, hem, fullness):
    """
    A gathered skirt from the waist down, held out by the petticoats underneath.
    """
    scale = dressing.scale
    hip = dressing.joint("Pelvis")[2]
    waist = hip + 0.12 * scale
    trunk = dressing.skin_where("Pelvis", "Spine", "Thigh")
    rows, columns = int((waist - hem) / 0.02), int(150 * scale)
    heights = np.linspace(waist, hem, rows)
    fitted = trunk_rings(trunk, np.maximum(heights, hip - 0.05 * scale), lambda z: 0.024 * scale)
    fitted[:, :, 2] = heights[:, None]
    angles = np.arange(DIRECTIONS) / DIRECTIONS * 2 * np.pi
    down = (waist - heights) / waist
    behind = 0.5 + 0.5 * np.sin(angles)
    spread_out = (fullness * down[:, None] ** 1.15) * (0.8 + 0.5 * behind)
    middles = fitted.mean(axis=1, keepdims=True)
    outward = fitted - middles
    reach = np.linalg.norm(outward, axis=2, keepdims=True)
    direction = outward / reach

    under = middles + direction * (reach + (spread_out * 0.8)[:, :, None])
    petticoat = closed_loft("petticoat", under)
    make_solid(petticoat, friction=5)

    around = np.arange(columns) / columns * DIRECTIONS
    low, share = np.floor(around).astype(int), around % 1
    fine = lambda rings: (  # noqa: E731
        rings[:, low] * (1 - share)[None, :, None] + rings[:, (low + 1) % DIRECTIONS] * share[None, :, None]
    )
    turn = around / DIRECTIONS * 2 * np.pi
    gathers = 0.5 + 0.5 * np.sin(turn * 26 + 0.8 * np.sin(turn * 5)) + 0.25 * np.sin(turn * 11 + 1)
    depth = 0.05 * scale * smoothstep(0, 0.3, down)
    cloth = fine(middles + direction * (reach + 0.006 + spread_out[:, :, None])) + fine(direction) * (
        gathers[None, :] * depth[:, None]
    )[:, :, None]
    faces = [
        (r * columns + k, (r + 1) * columns + k, (r + 1) * columns + (k + 1) % columns, r * columns + (k + 1) % columns)
        for r in range(rows - 1)
        for k in range(columns)
    ]
    shell = make_mesh("skirt", cloth.reshape(-1, 3), faces)
    fix_normals(shell)
    points = points_of(shell)
    garment = Garment("skirt", points, skirt_weights(dressing, shell, hem))
    garment.height = np.repeat(waist - (waist - heights), columns) - hem
    dressing.collider.collision.use = False
    pins = np.repeat(smoothstep(0.03, 0.0, waist - heights), columns)
    garment.settle(drape(shell, 45, pins, mass=0.5, bending=25, stretch=60, own_gap=0.004))
    dressing.collider.collision.use = True
    bpy.data.objects.remove(petticoat)
    # The skirt was draped where the figure started; the bones carry it into the pose
    garment.carry(dressing)
    return garment


def skirt_weights(dressing, shell, hem):
    """
    The skirt hangs from the hips, and the legs push it along: the thighs a little, the shins more toward the hem.
    """
    points = points_of(shell)
    hip, knee = dressing.joint("Pelvis")[2], dressing.joint("L_Calf")[2]
    weights = np.zeros((len(points), len(dressing.figure.names)))
    apart = abs(dressing.joint("L_Thigh")[0])
    left = smoothstep(-1.6 * apart, 1.6 * apart, points[:, 0] * np.sign(dressing.joint("L_Thigh")[0]))
    low = smoothstep(knee + 0.12 * dressing.scale, hem, points[:, 2])
    legs = 0.42 * smoothstep(hip + 0.02, knee, points[:, 2]) + 0.26 * low
    for side, share in (("L", left), ("R", 1 - left)):
        weights[:, dressing.figure.bone(f"{side}_Thigh")] = legs * share * (1 - 0.85 * low)
        weights[:, dressing.figure.bone(f"{side}_Calf")] = legs * share * 0.85 * low
    weights[:, dressing.figure.bone("Pelvis")] = 1 - legs
    return weights


def drape_cape(dressing, length, layers, fullness=0.0):
    """
    A cape laid on the shoulders of the finished pose, over everything worn so far.
    """
    scale = dressing.scale
    solids = [make_solid_copy(garment.settled) for garment in layers]
    bpy.context.scene.frame_set(MOVE_FRAMES + 1)
    collar = to_blender(dressing.posed_places[dressing.figure.bone("Neck")][:3, 3])[2] + 0.055 * scale
    spine = to_blender(dressing.posed_places[dressing.figure.bone("Head")][:3, 3])
    middle = np.array([spine[0], spine[1] - 0.012 * scale, collar])
    rows, columns = int(length / 0.018), int(110 * scale)
    turn = np.arange(columns) / columns * 2 * np.pi
    slope = 0.6 + fullness + 0.25 * np.cos(turn) ** 2
    # The collar goes around whatever is worn below it: a cape that starts inside a coat stays there
    under = np.concatenate([garment.final for garment in layers])
    under = under[(abs(under[:, 2] - collar + 0.02 * scale) < 0.04 * scale) & (abs(under[:, 0]) < 0.16 * scale)]
    middle[1] = (under[:, 1].min() + under[:, 1].max()) / 2
    under = under - middle
    facing = under[:, :2] @ np.stack([np.cos(turn), np.sin(turn)])
    aside = under[:, :2] @ np.stack([-np.sin(turn), np.cos(turn)])
    collar_size = np.where((abs(aside) < 0.02 * scale) & (facing > 0), facing, 0).max(axis=0) + 0.014 * scale
    collar_size = np.clip(collar_size, 0.068 * scale, 0.16 * scale)
    for _ in range(12):
        collar_size = (np.roll(collar_size, 1) + 2 * collar_size + np.roll(collar_size, -1)) / 4

    def cone(slope):
        slope = np.minimum(slope, 0.985)
        rings = []
        for along in np.linspace(0, length, rows):
            beyond = max(0, along - 0.03)
            out = collar_size + beyond * slope
            down = min(along, 0.03) + beyond * np.sqrt(1 - slope**2)
            rings.append(
                np.stack([middle[0] + np.cos(turn) * out, middle[1] + np.sin(turn) * out, middle[2] - down], axis=1)
            )
        return np.concatenate(rings)

    faces = [
        (r * columns + k, (r + 1) * columns + k, (r + 1) * columns + (k + 1) % columns, r * columns + (k + 1) % columns)
        for r in range(rows - 1)
        for k in range(columns)
    ]
    # It starts spread wider, clear of the shoulders, and closes to the shape it was cut in as it falls
    shell = make_mesh("cape", cone(np.minimum(slope + 0.16, 0.95)), faces)
    fix_normals(shell)
    garment = Garment("cape", cone(slope), None)
    garment.height = np.repeat(length - np.arange(rows) / (rows - 1) * length, columns)
    pins = np.repeat(np.arange(rows) < 3, columns).astype(float)
    garment.settle(drape(shell, 90, pins, mass=1.0, bending=12, stretch=60, own_gap=0, cut=garment.shape))
    garment.weights = dressing.posed_weights(garment.final)
    for solid in solids:
        bpy.data.objects.remove(solid)
    return garment


def make_solid_copy(thing):
    copy = thing.copy()
    copy.data = thing.data.copy()
    bpy.context.collection.objects.link(copy)
    make_solid(copy, gap=0.005, friction=4)
    return copy


class Garment:
    """
    One piece of clothing: `shape` as it was cut, `final` as it hangs, and how the bones pull on it.
    """

    def __init__(self, name, shape, weights):
        self.name, self.shape, self.weights = name, shape, weights
        self.height = self.sleeve = None  # meters above the hem and above the cuff
        self.settled = None
        self.braided = self.tucked_in = False

    def settle(self, settled):
        settled.name = self.name
        # Wool has no creases as sharp as the simulation's smallest ones
        smooth = settled.modifiers.new("smooth", "SMOOTH")
        smooth.factor, smooth.iterations = 1, 10 if self.name == "coat" else 2
        apply_modifiers(settled)
        self.settled = settled

    @property
    def final(self):
        return points_of(self.settled)

    def carry(self, dressing):
        joints, strongest = strongest_four(self.weights)
        moves = dressing.moves[-1] @ np.linalg.inv(dressing.moves[0])
        moved = to_blender(skin(from_blender(self.final), joints, strongest, moves))
        self.settled.data.vertices.foreach_set("co", moved.ravel())
        self.settled.data.update()


# --- Scarves ---


def lay_scarf(dressing, layers, fineness):
    """
    A knitted scarf wound twice around the neck, with both ends hanging down the front. `fineness` 1 makes the
    simple shape that is worn, more the detailed one that its picture is taken from.
    """
    scale = dressing.scale
    tree = BVHTree.FromPolygons(*everything(dressing, layers))
    collar = to_blender(dressing.posed_places[dressing.figure.bone("Neck")][:3, 3]) + np.array([0, 0, 0.03 * scale])

    def surface(angle, height):
        outward = Vector((np.cos(angle), np.sin(angle), 0))
        hit = tree.ray_cast(Vector((collar[0], collar[1], height)) + outward * 0.17 * scale, -outward)
        return max(0.055 * scale, 0.17 * scale - hit[3]) if hit[0] else 0.06 * scale

    sections = []
    turns = 2.12
    count = 44 * fineness
    start = -np.pi / 2 + 0.55
    reach = np.array([surface(start + i / 48 * 2 * np.pi, collar[2]) for i in range(49)])
    reach = np.minimum(reach, 0.085 * scale)
    for _ in range(4):
        reach = (np.roll(reach, 1) + 2 * reach + np.roll(reach, -1)) / 4
    for i in range(count + 1):
        turn = i / count * turns
        angle = start + turn * 2 * np.pi
        front = -np.sin(angle)
        layer = smoothstep(0.75, 1.25, turn)
        out = np.interp(turn % 1 * 48, np.arange(49), reach) + (0.02 + 0.018 * layer) * scale
        height = collar[2] + (-0.012 + 0.036 * layer - 0.02 * front - 0.006 * np.sin(angle * 2 + turn)) * scale
        center = np.array([collar[0] + np.cos(angle) * out, collar[1] + np.sin(angle) * out, height])
        outward = np.array([np.cos(angle), np.sin(angle), 0.15])
        puff = 1 + 0.1 * np.sin(turn * 17) + 0.06 * np.sin(turn * 31 + 1)
        sections.append((center, outward / np.linalg.norm(outward), np.array([0, 0, 1.0]), 0.021 * puff, 0.036 * puff))
    pieces = [knitted_roll(sections, scale, fineness, 0)]

    for x, length, seed, lift in ((0.035, 0.36, 1, 0.0), (-0.015, 0.29, 2, 0.014)):
        sections = []
        steps = 14 * fineness
        for i in range(steps + 1):
            down = i / steps
            height = collar[2] + (-0.005 - down * length) * scale
            across = collar[0] + (x + 0.02 * np.sin(down * 2.5 + seed) * (1 if x > 0 else -1)) * scale
            hits = [
                tree.ray_cast(Vector((across + aside * scale, -1, height)), Vector((0, 1, 0)))[0]
                for aside in np.linspace(-0.055, 0.055, 7)
            ]
            depth = min([hit.y for hit in hits if hit] or [collar[1] - 0.1 * scale])
            sections.append([across, depth - (0.012 + lift) * scale, height, down])
        path = np.array(sections)
        path[:, 1] = np.minimum.accumulate(path[:, 1])
        path[: 3 * fineness, 1] = np.minimum(path[: 3 * fineness, 1], collar[1] - 0.105 * scale)
        cloth = path[:, 1].copy()
        for _ in range(6 * fineness):
            path[1:-1, 1] = np.minimum(cloth[1:-1], (path[:-2, 1] + 2 * path[1:-1, 1] + path[2:, 1]) / 4)
        rolls = []
        for across, depth, height, down in path:
            wide = (0.026 + 0.02 * smoothstep(0, 0.6, down)) * (1 + 0.05 * np.sin(down * 14 + seed))
            thick = 0.017 - 0.008 * smoothstep(0, 0.6, down)
            swing = 0.25 * np.sin(down * 3 + seed)
            facing = np.array([swing, -1, 0]) / np.hypot(swing, 1)
            rolls.append((np.array([across, depth, height]), facing, np.array([1.0, swing, 0]), thick, wide))
        pieces.append(knitted_roll(rolls, scale, fineness, seed))
        pieces.append(fringe(rolls[-1], scale, seed))
    return pieces


def knitted_roll(sections, scale, fineness, seed):
    """
    Bunched knitting along a path. Each section is a middle, the directions of its thickness and width, and both sizes.
    """
    sides = 12 * fineness
    points, faces = [], []
    for i, (middle, out, wide, thickness, width) in enumerate(sections):
        along = i / fineness
        for k in range(sides):
            angle = k / sides * 2 * np.pi
            folds = 1 + 0.16 * np.sin(angle * 3 + along * 0.16 + seed) + 0.08 * np.sin(angle * 5 - along * 0.23)
            if fineness > 1:
                folds += 0.05 * np.sin(angle * 9 + along * 0.1 + seed * 2) + 0.035 * np.sin(angle * 34)
                folds += 0.012 * np.sin(along * 5.5)
            points.append(
                middle + (out * np.cos(angle) * thickness + wide * np.sin(angle) * width) * folds * scale
            )
    for i in range(len(sections) - 1):
        for k in range(sides):
            after = (k + 1) % sides
            faces.append((i * sides + k, i * sides + after, (i + 1) * sides + after, (i + 1) * sides + k))
    faces.append(tuple(range(sides)))
    faces.append(tuple((len(sections) - 1) * sides + k for k in range(sides)))
    roll = make_mesh("scarf", points, faces)
    fix_normals(roll)
    return roll


def fringe(section, scale, seed):
    middle, out, wide, _, width = section
    chance = np.random.default_rng(seed)
    points, faces = [], []
    for strand in np.linspace(-0.92, 0.92, 9):
        first = len(points)
        top = middle + wide * strand * width * scale
        lean = chance.uniform(-0.008, 0.008, 2)
        for share, radius in ((0, 0.0035), (0.3, 0.0042), (1, 0.003)):
            place = top + np.array([lean[0] * share, lean[1] * share, 0.006 - 0.05 * share]) * scale
            for k in range(4):
                angle = k / 4 * 2 * np.pi
                points.append(place + (wide * np.cos(angle) + out * np.sin(angle)) * radius * scale)
        for ring in range(2):
            for k in range(4):
                a, b = first + ring * 4 + k, first + ring * 4 + (k + 1) % 4
                faces.append((a, b, b + 4, a + 4))
        faces.append((first + 8, first + 9, first + 10, first + 11))
    strands = make_mesh("scarf", points, faces)
    fix_normals(strands)
    return strands


# --- Tailoring ---


def add_tailoring(dressing, garment, fine):
    """
    Raises the lapped front, cuffs, seams and hems on the detailed cloth. They are placed on the garment as it was
    cut. Returns those places, and how strongly each point belongs to a dark braid, 0 to 1.
    """
    cut = refined_places(garment.settled, garment.shape)
    corners = np.stack([garment.height if garment.height is not None else np.zeros(len(garment.shape))] * 3, axis=1)
    if garment.sleeve is not None:
        corners[:, 1] = garment.sleeve
    height, sleeve = refined_places(garment.settled, corners)[:, :2].T

    scale = dressing.scale
    x, y, z = cut.T
    raised, braid = np.zeros(len(cut)), np.zeros(len(cut))
    step = 0.004
    line = lambda distance, width: np.exp(-((distance / width) ** 2))  # noqa: E731

    if garment.name == "coat":
        hip = dressing.joint("Pelvis")[2]
        on_sleeve = sleeve > 0
        front = ~on_sleeve & (y < garment.shape[:, 1].mean() - 0.02)
        lap = smoothstep(LAP * scale + step, LAP * scale - step, x) * front
        raised += 0.0035 * lap - 0.0014 * line(x - (LAP - 0.012) * scale, 0.0022) * front
        cuff = smoothstep(0.095 * scale + step, 0.095 * scale - step, sleeve) * on_sleeve
        raised += 0.003 * cuff
        braid = np.maximum(braid, line(sleeve - 0.082 * scale, 0.005) * on_sleeve * garment.braided)
        if not garment.tucked_in:
            hem = cut[:, 2].min()
            back = ~on_sleeve & ~front
            raised -= 0.0014 * line(z - hem - 0.03, 0.0022) * ~on_sleeve
            raised -= 0.0018 * line(x, 0.0025) * back
            belt = smoothstep(0.026, 0.026 - step, abs(z - hip - 0.11 * scale)) * back
            raised += 0.003 * belt * smoothstep(0.15 * scale + step, 0.15 * scale - step, abs(x))
            for side in (-1, 1):
                flap = smoothstep(0.03, 0.03 - step, abs(z - hip + 0.015 * scale))
                flap *= smoothstep(0.075 * scale, 0.075 * scale - step, abs(x - side * 0.135 * scale))
                raised += 0.0028 * flap * front
    if garment.name == "skirt":
        raised -= 0.0016 * line(height - 0.045 * scale, 0.0025)
        for i in range(3):
            braid = np.maximum(braid, smoothstep(0.009, 0.005, abs(height - (0.1 + 0.035 * i) * scale)))
        top = garment.height.max()
        band = smoothstep(0.042 * scale + step, 0.042 * scale - step, top - height)
        raised += 0.004 * band
        braid = np.maximum(braid, band)
        raised += 0.0012 * braid
    if garment.name == "cape":
        front = y < garment.shape[:, 1].mean()
        lap = smoothstep(0.012 * scale + step, 0.012 * scale - step, x) * front
        raised += 0.003 * lap - 0.0012 * line(height - 0.02 * scale, 0.002)
        if garment.braided:
            braid = smoothstep(0.012, 0.009, abs(height - 0.028 * scale))
            raised += 0.0012 * braid

    normals = np.empty(len(cut) * 3)
    fine.data.vertices.foreach_get("normal", normals)
    moved = points_of(fine) + normals.reshape(-1, 3) * raised[:, None]
    fine.data.vertices.foreach_set("co", moved.ravel())
    fine.data.update()
    return cut, braid


def refine(thing, levels=2):
    finer = thing.modifiers.new("finer", "SUBSURF")
    finer.levels = finer.render_levels = levels
    finer.boundary_smooth = "PRESERVE_CORNERS"
    apply_modifiers(thing)


def refined_places(thing, places):
    """
    Where each point of the refined mesh would be if the points of `thing` were at `places`. This works on a copy,
    since a mesh made anew numbers its edges, and so the added points, in another order.
    """
    copy = thing.copy()
    copy.data = thing.data.copy()
    bpy.context.collection.objects.link(copy)
    copy.data.vertices.foreach_set("co", np.asarray(places, np.float32).ravel())
    copy.data.update()
    refine(copy)
    refined = points_of(copy)
    bpy.data.objects.remove(copy)
    return refined


BUTTON_SIDES = 10


def add_buttons(dressing, garment):
    """
    Two rows of buttons down the front and a pair on the half belt, as [points, faces, weights].
    """
    scale = dressing.scale
    hip, chest = dressing.joint("Pelvis")[2], dressing.joint("Spine2")[2]
    low, high = hip - 0.04 * scale, chest + 0.03 * scale
    middle = garment.shape[:, 1].mean()
    places = [(x * scale, z, -1) for x in (LAP - 0.03, -LAP + 0.01) for z in np.linspace(low, high, 4)]
    if not garment.tucked_in:
        places += [(side * 0.125 * scale, hip + 0.11 * scale, 1) for side in (-1, 1)]
    normals = np.empty(len(garment.shape) * 3)
    garment.settled.data.vertices.foreach_get("normal", normals)
    normals = normals.reshape(-1, 3)
    points, faces, weights = [], [], []
    for x, z, side in places:
        candidates = ((garment.shape[:, 1] - middle) * side > 0) & (garment.sleeve < 0)
        distance = np.hypot(garment.shape[:, 0] - x, garment.shape[:, 2] - z) + ~candidates * 9
        nearest = np.argsort(distance)[:3]
        closeness = 1 / (distance[nearest] + 1e-4)
        closeness /= closeness.sum()
        place = closeness @ garment.final[nearest]
        out = closeness @ normals[nearest]
        out /= np.linalg.norm(out)
        across = np.cross(out, (0, 0, 1))
        across /= np.linalg.norm(across)
        up = np.cross(across, out)
        first = len(points)
        for radius, height in ((0.0125, 0.002), (0.012, 0.0062), (0.008, 0.0078)):
            for k in range(BUTTON_SIDES):
                angle = k / BUTTON_SIDES * 2 * np.pi
                rim = across * np.cos(angle) + up * np.sin(angle)
                points.append(place + (rim * radius + out * height) * scale**0.5)
        for ring in range(2):
            for k in range(BUTTON_SIDES):
                a, b = first + ring * BUTTON_SIDES + k, first + ring * BUTTON_SIDES + (k + 1) % BUTTON_SIDES
                faces.append((a, b, b + BUTTON_SIDES, a + BUTTON_SIDES))
        faces.append(tuple(first + 2 * BUTTON_SIDES + k for k in range(BUTTON_SIDES)))
        weights += [closeness @ garment.weights[nearest]] * (3 * BUTTON_SIDES)
    buttons = make_mesh("buttons", points, faces)
    fix_normals(buttons)
    return buttons, np.array(weights)


def everything(dressing, garments):
    """
    The body and what it wears as one list of points and one of triangles.
    """
    points, faces, first = [], [], 0
    for garment in garments:
        garment.settled.data.calc_loop_triangles()
        triangles = np.empty(len(garment.settled.data.loop_triangles) * 3, int)
        garment.settled.data.loop_triangles.foreach_get("vertices", triangles)
        points.append(garment.final)
        faces.append(triangles.reshape(-1, 3) + first)
        first += len(points[-1])
    return np.concatenate(points).tolist(), np.concatenate(faces).tolist()


# --- Everyone's clothes ---


def dress(name, *, clip=None, pose=None, cape=0.0, skirt_hem=None, coat_hem=0.42, sits=False):
    """
    Makes and saves the clothes for one figure. Lengths are for an adult of usual height.
    """
    began = time.time()
    model = name.removesuffix("_driver")
    dressing = Dressing(model, lambda figure: figure.pose_turns(pose) if pose else figure.clip_turns(clip))
    scale = dressing.scale
    hip = dressing.joint("Pelvis")[2]
    garments = []
    if skirt_hem is not None:
        skirt = drape_skirt(dressing, skirt_hem * scale, 0.21 * scale)
        coat = drape_coat(dressing, hip + 0.05 * scale, looseness=0.012, flare=0, tucked_in=True)
        garments += [skirt, coat]
    else:
        if sits:
            add_seat(dressing)
        coat = drape_coat(dressing, coat_hem * scale, is_open=sits)
        garments.append(coat)
    capes = []
    if cape:
        capes.append(drape_cape(dressing, cape * scale, [coat]))
        capes[0].braided = skirt_hem is not None
    garments += capes
    log(f"{name} draped after {time.time() - began:.0f} s")

    simples, pulls, detailed, scarves = [], [], [], []
    for garment in garments:
        fine = garment.settled.copy()
        fine.data = garment.settled.data.copy()
        bpy.context.collection.objects.link(fine)
        refine(fine)
        fine_cut, braid = add_tailoring(dressing, garment, fine)
        simple, simple_cut, weights = simplify(garment)
        simples.append(simple)
        pulls.append(weights)
        detailed.append((simple, simple_cut, fine, fine_cut, braid))
        garment.settled.hide_render = True
    if skirt_hem is None:
        upper = [coat, *capes]
        scarves = list(zip(lay_scarf(dressing, upper, 1), lay_scarf(dressing, upper, 4), strict=True))
        simples += [simple for simple, _ in scarves]
    unwrap(simples)
    bake_pictures(name, detailed, scarves)

    moves = dressing.moves[-1]
    parts = {}
    for garment, simple, weights in zip(garments, simples, pulls):
        weights = add_thickness(simple, weights, 0.006)
        parts[garment.name] = packed_part(simple, weights, moves)
    if scarves:
        select(*(simple for simple, _ in scarves))
        bpy.ops.object.join()
        scarf = bpy.context.object
        parts["scarf"] = packed_part(scarf, dressing.posed_weights(points_of(scarf)), moves)
    buttons, weights = add_buttons(dressing, coat)
    if not capes or skirt_hem is None:
        parts["buttons"] = packed_part(buttons, weights, moves)
    has_long_skirt = skirt_hem is not None and skirt_hem < 0.1
    hidden = covered_triangles(dressing, garments, shows_legs=sits, has_long_skirt=has_long_skirt)
    save_clothes(name, dressing, parts, hidden)
    log(f"{name} finished after {time.time() - began:.0f} s")
    return garments, simples


def add_seat(dressing):
    """
    The driver's box, which comes up from below once the figure has sat down.
    """
    hip = dressing.stages[-1][np.isin(dressing.bone_names, ["Bip01_Pelvis"])]
    top = hip[:, 2].min() + 0.012
    corners = [(x, y, z) for z in (-0.3, 0) for y in (-0.22, 0.3) for x in (-0.6, 0.6)]
    faces = [(0, 2, 3, 1), (4, 5, 7, 6), (0, 1, 5, 4), (2, 6, 7, 3), (0, 4, 6, 2), (1, 3, 7, 5)]
    seat = make_mesh("seat", corners, faces)
    seat.location = (0, 0, top - 0.5)
    seat.keyframe_insert("location", frame=MOVE_FRAMES - 6)
    seat.location = (0, 0, top)
    seat.keyframe_insert("location", frame=MOVE_FRAMES + 8)
    make_solid(seat)
    seat.hide_render = True


WARDROBE = {
    "Male_Adult_13_driver": {"cape": 0.46, "sits": True},
    "Male_Adult_05": {"clip": "m_idle"},
    "Male_Adult_07": {"clip": "m_idle", "cape": 0.42},
    "Male_Adult_13": {"clip": "m_idle", "coat_hem": 0.36},
    "Male_Child_01": {"clip": "m_idle", "coat_hem": 0.5},
    "Female_Adult_02": {"clip": "f_idle", "skirt_hem": 0.015, "cape": 0.44},
    "Female_Adult_09": {"clip": "f_idle", "skirt_hem": 0.015, "cape": 0.5},
    "Female_Adult_14": {"clip": "f_idle", "skirt_hem": 0.015, "cape": 0.47},
    "Female_Adult_15": {"clip": "f_idle", "skirt_hem": 0.015, "cape": 0.42},
    "Female_Child_01": {"clip": "f_idle", "skirt_hem": 0.3, "cape": 0.4},
}


if __name__ == "__main__":
    chosen = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else list(WARDROBE)
    for person in chosen:
        choices = WARDROBE[person]
        if choices.get("sits"):
            choices["pose"] = json.loads((Path(__file__).parent / "driverPose.json").read_text())
        dress(person, **choices)
