"""
Reads one of the ride's people: the body, its skeleton, and the poses it is dressed in.

Everything here is in the model's own space: centimeters, y up, facing +z.
"""

import base64
import json
import struct
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parents[2]
RIG = ROOT / "public/assets/rig"

COMPONENT_TYPES = {5121: np.uint8, 5123: np.uint16, 5125: np.uint32, 5126: np.float32}
WIDTHS = {"SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4, "MAT4": 16}


def rotation_matrix(quaternion):
    x, y, z, w = quaternion / np.linalg.norm(quaternion)
    return np.array(
        [
            [1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)],
            [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)],
            [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)],
        ]
    )


def quaternion_of(matrix):
    m = matrix[:3, :3] / np.linalg.norm(matrix[:3, :3], axis=0)
    # The largest eigenvector of this matrix is the rotation, whatever its angle
    k = np.array(
        [
            [m[0, 0] - m[1, 1] - m[2, 2], m[1, 0] + m[0, 1], m[2, 0] + m[0, 2], m[2, 1] - m[1, 2]],
            [m[1, 0] + m[0, 1], m[1, 1] - m[0, 0] - m[2, 2], m[2, 1] + m[1, 2], m[0, 2] - m[2, 0]],
            [m[2, 0] + m[0, 2], m[2, 1] + m[1, 2], m[2, 2] - m[0, 0] - m[1, 1], m[1, 0] - m[0, 1]],
            [m[2, 1] - m[1, 2], m[0, 2] - m[2, 0], m[1, 0] - m[0, 1], m[0, 0] + m[1, 1] + m[2, 2]],
        ]
    )
    return np.linalg.eigh(k)[1][:, 3]


def slerp(a, b, share):
    cosine = float(a @ b)
    if cosine < 0:
        b, cosine = -b, -cosine
    if cosine > 0.9995:
        mixed = a + (b - a) * share
        return mixed / np.linalg.norm(mixed)
    angle = np.arccos(cosine)
    return (np.sin((1 - share) * angle) * a + np.sin(share * angle) * b) / np.sin(angle)


class Figure:
    def __init__(self, name):
        self.name = name
        glb = base64.b64decode(json.loads((RIG / f"{name}.json").read_text())["glb"])
        json_length = struct.unpack_from("<I", glb, 12)[0]
        self.gltf = json.loads(glb[20 : 20 + json_length])
        self.data = glb[28 + json_length :]
        self.nodes = self.gltf["nodes"]
        self.parent = {child: i for i, node in enumerate(self.nodes) for child in node.get("children", [])}
        skin = self.gltf["skins"][0]
        self.joints = skin["joints"]
        self.names = [self.nodes[joint].get("name", "") for joint in self.joints]
        self.inverse_binds = self.read(skin["inverseBindMatrices"]).reshape(-1, 4, 4).transpose(0, 2, 1).astype(float)
        self.parts = {}
        for node in self.nodes:
            if "mesh" not in node:
                continue
            for primitive in self.gltf["meshes"][node["mesh"]]["primitives"]:
                attributes = primitive["attributes"]
                weights = self.read(attributes["WEIGHTS_0"]).astype(float)
                joints = self.read(attributes["JOINTS_0"]).astype(int)
                # Not every part's skin lists the bones in the same order
                order = self.gltf["skins"][node["skin"]]["joints"]
                joints = np.array([self.joints.index(joint) for joint in order])[joints]
                self.parts[node["name"]] = {
                    "points": self.read(attributes["POSITION"]).astype(float),
                    "triangles": self.read(primitive["indices"]).reshape(-1, 3).astype(int),
                    "joints": joints,
                    "weights": weights / weights.sum(axis=1, keepdims=True),
                }
        self.rest = {i: self.local_parts(node) for i, node in enumerate(self.nodes)}

    def read(self, index):
        accessor = self.gltf["accessors"][index]
        view = self.gltf["bufferViews"][accessor["bufferView"]]
        kind, width = COMPONENT_TYPES[accessor["componentType"]], WIDTHS[accessor["type"]]
        start = view.get("byteOffset", 0) + accessor.get("byteOffset", 0)
        stride = view.get("byteStride", 0) // np.dtype(kind).itemsize or width
        raw = np.frombuffer(self.data, kind, (accessor["count"] - 1) * stride + width, start)
        rows = np.lib.stride_tricks.sliding_window_view(raw, width)[::stride] if stride != width else raw.reshape(-1, width)
        return rows[:, 0] if width == 1 else rows.copy()

    @staticmethod
    def local_parts(node):
        if "matrix" in node:
            matrix = np.array(node["matrix"], float).reshape(4, 4).T
            return matrix[:3, 3], quaternion_of(matrix), np.linalg.norm(matrix[:3, :3], axis=0)
        return (
            np.array(node.get("translation", (0, 0, 0)), float),
            np.array(node.get("rotation", (0, 0, 0, 1)), float),
            np.array(node.get("scale", (1, 1, 1)), float),
        )

    def bone_places(self, turns):
        """
        Every joint's place, as matrices, with the bones in `turns` (numbered by node) turned that way.
        """
        places = {}

        def place(i):
            if i not in places:
                shift, turn, scale = self.rest[i]
                local = np.eye(4)
                local[:3, :3] = rotation_matrix(turns.get(i, turn)) * scale
                local[:3, 3] = shift
                places[i] = place(self.parent[i]) @ local if i in self.parent else local
            return places[i]

        return np.array([place(joint) for joint in self.joints])

    def clip_turns(self, clip, frame=0):
        moves = json.loads((RIG / "moves.json").read_text())[clip]["tr"]
        numbered = {node.get("name"): i for i, node in reversed(list(enumerate(self.nodes)))}
        return {
            numbered[bone]: np.array(values[frame * 4 : frame * 4 + 4], float)
            for bone, values in moves.items()
            if bone in numbered
        }

    def pose_turns(self, places):
        """
        The turns that bring the bones to `places`, a matrix for each bone name (as listed by three.js).
        """
        world = {name: np.array(values, float).reshape(4, 4).T for name, values in places.items()}
        turns = {}
        for joint, name in zip(self.joints, self.names):
            parent = self.nodes[self.parent[joint]].get("name") if joint in self.parent else None
            if name in world and parent in world:
                turns[joint] = quaternion_of(np.linalg.inv(world[parent]) @ world[name])
        return turns

    def moves_between(self, turns, share):
        """
        The skinning matrices for a pose `share` of the way from the rest pose to `turns`.
        """
        blended = {i: slerp(self.rest[i][1], turn, share) for i, turn in turns.items()}
        return self.bone_places(blended) @ self.inverse_binds

    def bone(self, name):
        return self.names.index(f"Bip01_{name}")


def blend_moves(moves, joints, weights):
    return np.einsum("vk,vkij->vij", weights, moves[joints])


def skin(points, joints, weights, moves):
    blended = blend_moves(moves, joints, weights)
    return np.einsum("vij,vj->vi", blended[:, :3, :3], points) + blended[:, :3, 3]


def unskin(points, joints, weights, moves):
    """
    Finds the points that `skin` brings to `points`.
    """
    inverse = np.linalg.inv(blend_moves(moves, joints, weights))
    return np.einsum("vij,vj->vi", inverse[:, :3, :3], points) + inverse[:, :3, 3]
