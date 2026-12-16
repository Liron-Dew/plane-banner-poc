"""Build the smooth high-wing trainer based on Vestta's second banner aircraft."""

from collections import defaultdict
from math import cos, pi, radians, sin, sqrt, tau
from pathlib import Path
import json
import struct


def add(a, b):
    return tuple(x + y for x, y in zip(a, b))


def sub(a, b):
    return tuple(x - y for x, y in zip(a, b))


def scale(a, factor):
    return tuple(x * factor for x in a)


def cross(a, b):
    return (a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0])


def unit(a):
    length = sqrt(sum(component * component for component in a))
    return scale(a, 1 / length) if length > 1e-10 else (0., 1., 0.)


def grid(rows, columns, closed=False, reverse=False):
    """Join sampled profiles with smooth vertex sharing across the seam."""
    faces = []
    for row in range(rows - 1):
        for column in range(columns if closed else columns - 1):
            a = row * columns + column
            b = row * columns + ((column + 1) % columns)
            c, d = a + columns, b + columns
            faces.extend(((a, b, c), (b, d, c)) if reverse else ((a, c, b), (b, c, d)))
    return faces


def normal_vectors(vertices, faces):
    totals = [(0., 0., 0.) for _ in vertices]
    for a, b, c in faces:
        normal = cross(sub(vertices[b], vertices[a]), sub(vertices[c], vertices[a]))
        for index in (a, b, c):
            totals[index] = add(totals[index], normal)
    return [unit(total) for total in totals]


materials = []
material_ids = {}


def paint(name, rgb, roughness, metallic=0, clearcoat=0, emission=None):
    material = {'name': name, 'pbrMetallicRoughness': {
        'baseColorFactor': [*rgb, 1.],
        'roughnessFactor': roughness, 'metallicFactor': metallic,
    }}
    if clearcoat:
        material['extensions'] = {'KHR_materials_clearcoat': {
            'clearcoatFactor': clearcoat, 'clearcoatRoughnessFactor': .18,
        }}
    if emission:
        material['emissiveFactor'] = emission
    material_ids[name] = len(materials)
    materials.append(material)


paint('Pearl white', (.9, .89, .84), .29, .07, .46)
paint('Warm interior trim', (.22, .14, .081), .53)
paint('Cockpit glazing', (.016, .049, .068), .19, .33, .43)
paint('Cabin glazing', (.067, .048, .029), .24, .32, .44)
paint('Crimson pinstripe', (.61, .016, .022), .27, .1, .36)
paint('Deep red', (.34, .01, .02), .37, .05)
paint('Black pinstripe', (.022, .026, .028), .38)
paint('Midnight blue tail mark', (.019, .056, .23), .33)
paint('Satin aluminum', (.61, .66, .68), .23, .81)
paint('Tire rubber', (.022, .026, .029), .72)
paint('Wheel hubs', (.43, .44, .44), .32, .59)
paint('Propeller blades', (.045, .058, .066), .34, .33)
paint('Panel seams', (.25, .26, .26), .61)
paint('Red light lens', (.69, .022, .012), .24, emission=[.27, .004, .003])
paint('Green light lens', (.035, .43, .14), .24, emission=[.008, .15, .026])
paint('Landing light', (.86, .84, .72), .15, emission=[.38, .34, .25])

parts = defaultdict(lambda: defaultdict(lambda: ([], [], [])))


def surface(material, vertices, faces, part='Airframe', normals=None):
    target, vectors, indices = parts[part][material]
    offset = len(target)
    target.extend(vertices)
    vectors.extend(normals if normals is not None else normal_vectors(vertices, faces))
    indices.extend(index + offset for face in faces for index in face)


# Stations are longitudinal z, center height, half-width, top radius and belly radius.
body = [
    (-4.57, .31, .018, .025, .022), (-4.39, .31, .094, .10, .091),
    (-4.04, .28, .18, .16, .16), (-3.55, .24, .255, .21, .21),
    (-2.93, .18, .34, .28, .28), (-2.28, .12, .42, .37, .36),
    (-1.73, .10, .49, .48, .44), (-1.24, .10, .574, .62, .54),
    (-.76, .12, .622, .715, .63), (-.2, .13, .641, .78, .67),
    (.42, .13, .64, .795, .68), (.78, .12, .625, .78, .68),
    (1.08, .10, .609, .698, .651), (1.42, .06, .589, .57, .61),
    (1.75, .025, .56, .445, .56), (2.09, -.014, .526, .399, .507),
    (2.43, -.024, .507, .386, .485), (2.72, -.006, .431, .343, .418),
    (2.96, .024, .313, .268, .318), (3.12, .067, .175, .176, .19),
    (3.17, .079, .086, .089, .092),
]


def interpolate(stations, z):
    i = next((i for i in range(len(stations) - 1) if z <= stations[i + 1][0]), len(stations) - 2)
    a, b = stations[i], stations[i + 1]
    prev, following = stations[max(0, i - 1)], stations[min(len(stations) - 1, i + 2)]
    step = b[0] - a[0]
    t = min(1, max(0, (z - a[0]) / step))
    results = []
    for field in range(1, len(a)):
        before = (b[field] - prev[field]) * step / (b[0] - prev[0])
        after = (following[field] - a[field]) * step / (following[0] - a[0])
        results.append((2*t**3 - 3*t**2 + 1)*a[field] + (t**3 - 2*t**2 + t)*before
                       + (-2*t**3 + 3*t**2)*b[field] + (t**3 - t**2)*after)
    return results


def fuselage(z, angle, offset=0):
    center, width, top, belly = interpolate(body, z)
    a, b = sin(angle), cos(angle)
    exponent = .83 if -.95 < z < 1.18 else .94
    x = (abs(a) ** exponent) * (width + offset) * (1 if a >= 0 else -1)
    y = (abs(b) ** exponent) * ((top if b >= 0 else belly) + offset) * (1 if b >= 0 else -1)
    return x, center + y, z


def hull(material, stations, point, length_steps=72, sides=48, part='Airframe'):
    start, end = stations[0][0], stations[-1][0]
    vertices = [point(start + (end - start) * row / length_steps, tau * col / sides)
                for row in range(length_steps + 1) for col in range(sides)]
    faces = grid(length_steps + 1, sides, closed=True)
    for row, front in ((0, False), (length_steps, True)):
        first = row * sides
        end_point = tuple(sum(vertices[first+i][axis] for i in range(sides))/sides for axis in range(3))
        center = len(vertices)
        vertices.append(end_point)
        for col in range(sides):
            nxt = first + (col + 1) % sides
            faces.append((center, first+col, nxt) if not front else (center, nxt, first + col))
    surface(material, vertices, faces, part)


hull('Pearl white', body, fuselage)


def foil(stations, materials_and_sections, part='Airframe', mirror=False, vertical=False):
    """Loft rounded NACA-style profiles. Station entries are span, lead, chord, height and thickness."""
    for material, start, end in materials_and_sections:
        samples = sorted({start, end, *(station[0] for station in stations if start < station[0] < end)})
        ring_count = 24
        for side in (-1, 1) if mirror else (1,):
            vertices = []
            for span in samples:
                leading, chord, height, thickness = interpolate(stations, span)
                for i in range(ring_count):
                    phase = tau * i / ring_count
                    u = (1 - cos(phase)) * .5
                    profile = 5 * thickness * chord * (.2969 * sqrt(u) - .126 * u - .3516 * u*u
                               + .2843 * u**3 - .1036 * u**4)
                    raised = profile if sin(phase) >= 0 else -profile
                    camber = .016 * chord * sin(pi * u)
                    if vertical:
                        vertices.append((height + raised, span, leading - chord * u))
                    else:
                        vertices.append((side * span, height + raised + camber, leading - chord * u))
            surface(material, vertices, grid(len(samples), ring_count, True, (side < 0) != vertical), part)


wing = [
    (0, 1.47, 1.76, .886, .127), (.53, 1.45, 1.73, .907, .125),
    (1.12, 1.44, 1.65, .927, .12), (1.93, 1.43, 1.55, .946, .117),
    (2.8, 1.41, 1.45, .984, .111), (3.65, 1.37, 1.35, 1.028, .106),
    (4.47, 1.30, 1.22, 1.067, .103), (5.04, 1.23, 1.11, 1.096, .099),
    (5.29, 1.18, .95, 1.107, .092), (5.43, 1.03, .70, 1.117, .085),
    (5.50, .85, .37, 1.12, .07), (5.52, .65, .08, 1.12, .025),
]
foil(wing, [('Pearl white', 0, 5.52)], mirror=True)

tailplane = [
    (0, -2.95, 1.36, .37, .105), (.54, -3.11, 1.2, .398, .104),
    (1.15, -3.36, .94, .426, .1), (1.58, -3.56, .70, .441, .09),
    (1.75, -3.69, .51, .448, .078), (1.87, -3.91, .20, .452, .06),
    (1.89, -4.02, .051, .452, .03),
]
foil(tailplane, [('Pearl white', 0, 1.89)], mirror=True)

fin = [
    (.36, -2.67, 1.72, 0, .12), (.54, -2.94, 1.53, 0, .11),
    (.76, -3.21, 1.31, 0, .104), (1.12, -3.44, 1.15, 0, .1),
    (1.49, -3.68, .98, 0, .091), (1.78, -3.88, .83, 0, .085),
    (1.99, -4.02, .69, 0, .078), (2.07, -4.14, .51, 0, .069),
    (2.105, -4.26, .31, 0, .043), (2.113, -4.40, .045, 0, .025),
]
foil(fin, [('Pearl white', .36, 2.113)], vertical=True)


def rounded_patch(material, mapper, corner=.74):
    """Sample rounded decals on the shaped surface instead of projecting a flat plane."""
    steps, rings = 36, 7
    vertices = []
    for ring in range(rings + 1):
        radius = max(.001, ring / rings)
        for i in range(steps):
            theta = tau * i / steps
            axes = [(1 if v >= 0 else -1) * abs(v)**corner for v in (cos(theta), sin(theta))]
            vertices.append(mapper(axes[0] * radius, axes[1] * radius))
    faces = grid(rings + 1, steps, True)
    surface(material, vertices, faces)
    # These conforming skins have no thickness and can be seen from either side.
    front_material = materials[material_ids[material]]
    front_material['doubleSided'] = True


def glazing(name, z_back, z_front, low, high, side=None):
    def coordinates(u, v):
        angle = radians((low+high)*.5 + (high-low)*.5*v)
        fore = z_front + (.16 * abs(v) if side is None else .12 * v)
        z = (z_back+fore)*.5 + (fore-z_back)*.5*u
        angle = angle if side is None else side*angle
        return fuselage(z, angle, .015)
    rounded_patch(name, coordinates, .48)


glazing('Cockpit glazing', .68, 1.53, -57, 57)
for side in (-1, 1):
    glazing('Cockpit glazing', -.04, .73, 58, 94, side)
    glazing('Cabin glazing', -.73, -.15, 59, 92, side)
    glazing('Cabin glazing', -1.20, -.82, 61, 90, side)


def stripe(material, side, start, end, angle, thickness, curve):
    rows = 36
    offset = {'Crimson pinstripe': .019, 'Black pinstripe': .024, 'Deep red': .029}.get(material, .021)
    vertices = []
    for i in range(rows + 1):
        t = i / rows
        z = start + (end - start) * t
        center = angle + curve(t)
        width = max(.12, sin(pi*t)**.69) * thickness
        for j in range(3):
            degrees = center + (j/2 - .5)*width
            vertices.append(fuselage(z, side*radians(degrees), offset))
    surface(material, vertices, grid(rows + 1, 3, reverse=side < 0))


for side in (-1, 1):
    stripe('Crimson pinstripe', side, -3.82, 2.13, 104, 6.4, lambda t: 15*sin(pi*t) - 7*t)
    stripe('Black pinstripe', side, -2.97, 1.1, 110, 5.2, lambda t: 17*sin(pi*t) - 4*t)
    stripe('Deep red', side, -3.42, 1.48, 111, 3.1, lambda t: 22*sin(pi*t) - 3*t)
    stripe('Panel seams', side, .25, 2.65, 94, .39, lambda t: -3*t)


def ellipsoid(material, center, radii, part='Airframe', rows=10, columns=20):
    vertices = []
    normals = []
    for row in range(rows + 1):
        latitude = .0001 + (pi - .0002) * row / rows
        for col in range(columns):
            longitude = tau * col / columns
            vector = cos(longitude)*sin(latitude), cos(latitude), sin(longitude)*sin(latitude)
            vertices.append(add(center, tuple(d*r for d, r in zip(vector, radii))))
            normals.append(unit(tuple(d/r for d, r in zip(vector, radii))))
    surface(material, vertices, grid(rows + 1, columns, True, True), part, normals)


def connecting_rod(material, start, end, radii, sides=12, part='Airframe'):
    axis = unit(sub(end, start))
    ref = (0, 0, 1) if abs(axis[2]) < .85 else (0, 1, 0)
    right = unit(cross(ref, axis))
    up = unit(cross(axis, right))
    vertices = []
    normals = []
    for point, factor in ((start, .84), (start, 1), (end, .89), (end, .73)):
        for i in range(sides):
            phi = tau*i/sides
            radial = add(scale(right, cos(phi)), scale(up, sin(phi)))
            section = add(scale(right, radii[0]*cos(phi)), scale(up, radii[1]*sin(phi)))
            vertices.append(add(point, scale(section, factor)))
            normals.append(radial)
    surface(material, vertices, grid(4, sides, True, True), part, normals)


def tire(center, major, minor):
    # Wheel axes are lateral, in the X direction.
    steps, sides = 32, 12
    vertices = []
    normals = []
    for i in range(steps + 1):
        rim = tau*i/steps
        for j in range(sides):
            r = tau*j/sides
            distance = major + minor*cos(r)
            vertices.append(add(center, (minor*.88*sin(r), distance*cos(rim), distance*sin(rim))))
            normals.append(unit((sin(r)/.88, cos(r)*cos(rim), cos(r)*sin(rim))))
    surface('Tire rubber', vertices, grid(steps + 1, sides, True), normals=normals)
    for side in (-1, 1):
        ellipsoid('Wheel hubs', add(center, (side*minor*.64, 0, 0)), (minor*.66, major*.76, major*.76))
        ellipsoid('Satin aluminum', add(center, (side*minor*1.26, 0, 0)), (.016, major*.26, major*.26), rows=6, columns=12)


for side in (-1, 1):
    # High-wing strut and swept spring main gear.
    top = (side*2.52, .927, .64)
    bottom = (side*.46, -.408, .57)
    connecting_rod('Pearl white', bottom, top, (.043, .073))
    ellipsoid('Pearl white', bottom, (.07, .075, .142), rows=7)
    wheel = (side*1.075, -1.156, .31)
    connecting_rod('Pearl white', (side*.48, -.425, .53), (side*.812, -.805, .42), (.087, .047))
    connecting_rod('Pearl white', (side*.804, -.793, .42), wheel, (.064, .041))
    tire(wheel, .217, .089)
    # Cowling intake and cabin handle.
    ellipsoid('Black pinstripe', (side*.149, .144, 3.15), (.077, .07, .026))
    ellipsoid('Satin aluminum', (side*.57, .058, .50), (.012, .022, .067), rows=6, columns=12)
    # Leading edge lamp and wingtip position lights.
    ellipsoid('Black pinstripe', (side*3.64, 1.035, 1.361), (.128, .043, .019), rows=7)
    ellipsoid('Landing light', (side*3.64, 1.036, 1.37), (.108, .032, .016), rows=7)
    ellipsoid('Red light lens' if side < 0 else 'Green light lens',
              (side*5.447, 1.112, .913), (.077, .044, .085), rows=8)
    # A short tail flash follows the fin taper.
    def tail_flash(u, v, sign=side):
        height = 1.78 + v*.17
        leading, chord, _, thickness = interpolate(fin, height)
        fraction = .32 + .115*u + .04*v
        ridge = 5*thickness*chord*(.2969*sqrt(fraction)-.126*fraction-.3516*fraction**2
                                 +.2843*fraction**3-.1036*fraction**4)
        return sign*(ridge+.013), height, leading - chord*fraction
    rounded_patch('Midnight blue tail mark', tail_flash, .54)
    def tail_red(u, v, sign=side):
        height = 1.936 + v*.053
        leading, chord, _, thickness = interpolate(fin, height)
        fraction = .32 + .15*u
        ridge = 5*thickness*chord*(.2969*sqrt(fraction)-.126*fraction-.3516*fraction**2
                                 +.2843*fraction**3-.1036*fraction**4)
        return sign*(ridge+.013), height, leading - chord*fraction
    rounded_patch('Crimson pinstripe', tail_red, .58)

# The artwork carries a small SKYHAWK SP marking beneath the tail flash.
glyphs = {
    'S': ('111', '100', '111', '001', '111'),
    'K': ('101', '110', '100', '110', '101'),
    'Y': ('101', '101', '010', '010', '010'),
    'H': ('101', '101', '111', '101', '101'),
    'A': ('010', '101', '111', '101', '101'),
    'W': ('101', '101', '111', '111', '101'),
    'P': ('110', '101', '110', '100', '100'),
}

def fin_letter_point(side, fraction, height):
    leading, chord, _, thickness = interpolate(fin, height)
    ridge = 5*thickness*chord*(.2969*sqrt(fraction)-.126*fraction-.3516*fraction**2
                             +.2843*fraction**3-.1036*fraction**4)
    return side*(ridge+.009), height, leading - chord*fraction

for side in (-1, 1):
    for label, height, left, pixel in (('SKYHAWK', 1.59, .245, .016), ('SP', 1.483, .422, .014)):
        for letter, character in enumerate(label):
            for row, row_pixels in enumerate(glyphs[character]):
                for col, value in enumerate(row_pixels):
                    if value == '0':
                        continue
                    start = left + pixel * (4*letter + col)
                    end = start + pixel * .84
                    top = height - row*pixel
                    if side < 0:
                        start, end = 1-end, 1-start
                    shape = [fin_letter_point(side, u, y) for y in (top, top-pixel*.84) for u in (start, end)]
                    surface('Black pinstripe', shape, grid(2, 2, reverse=side < 0))

nose_wheel = (0, -1.15, 2.24)
connecting_rod('Pearl white', (0, -.428, 2.37), (0, -.754, 2.32), (.09, .075))
connecting_rod('Satin aluminum', (0, -.739, 2.321), (0, -1.003, 2.265), (.039, .041))
for side in (-1, 1):
    connecting_rod('Pearl white', (side*.081, -.935, 2.29), (side*.104, -1.148, 2.24), (.032, .043))
tire(nose_wheel, .179, .074)

# Cabin aerials, cowl seam, and control cable fairing.
connecting_rod('Satin aluminum', (0, .827, -.75), (0, 1.27, -1.105), (.018, .016), sides=8)
connecting_rod('Satin aluminum', (.105, .67, -1.55), (.109, 1.02, -1.82), (.013, .014), sides=8)
ellipsoid('Red light lens', (0, 2.083, -4.308), (.04, .046, .062), rows=7)
ellipsoid('Panel seams', (0, -.289, 2.858), (.104, .038, .027), rows=7)

# The spinner and blades use local coordinates around a distinct, animatable hub.
spinner_stations = [(-.11, .146), (-.035, .184), (.036, .179), (.131, .15),
                    (.223, .101), (.315, .043), (.345, .005)]


def spindle(z, theta):
    radius, = interpolate(spinner_stations, z)
    return radius*sin(theta), radius*cos(theta), z


hull('Satin aluminum', spinner_stations, spindle, 24, 36, 'Propeller')
for sign in (-1, 1):
    blade_sections = [
        (.108, -.030, .114, .036), (.215, -.028, .179, .034),
        (.359, -.049, .190, .026), (.54, -.084, .163, .018),
        (.71, -.111, .119, .013), (.87, -.144, .091, .009),
        (.987, -.168, .044, .004), (1.009, -.170, .009, .002),
    ]
    sections, profile_count = 30, 16
    blade = []
    for row in range(sections + 1):
        span = .108 + (.901*row/sections)
        offset, chord, depth = interpolate(blade_sections, span)
        for col in range(profile_count):
            theta = tau*col/profile_count
            x = offset + (.5 - .5*cos(theta)) * chord
            z = .012 + sin(theta)*depth + (x - offset - chord*.55)*(.22 - span*.12)
            blade.append((sign*x, sign*span, z))
    surface('Propeller blades', blade, grid(sections+1, profile_count, True, True), 'Propeller')
    mark = [(x, y, z + .001) for x, y, z in blade]
    first = 26 * profile_count
    surface('Satin aluminum', mark[first:29*profile_count], grid(3, profile_count, True, True), 'Propeller')


class Glb:
    def __init__(self):
        self.binary = bytearray()
        self.views = []
        self.accessors = []
        self.meshes = []

    def accessor(self, data, fmt, width, kind, target=None, bounds=False):
        while len(self.binary) % 4:
            self.binary.append(0)
        start = len(self.binary)
        self.binary.extend(struct.pack('<' + str(len(data)) + fmt, *data))
        view = {'buffer': 0, 'byteOffset': start, 'byteLength': len(self.binary) - start}
        if target is not None:
            view['target'] = target
        self.views.append(view)
        info = {'bufferView': len(self.views)-1, 'componentType': {'f':5126, 'H':5123}[fmt],
                'count': len(data)//width, 'type': kind}
        if bounds:
            info['min'] = [min(data[i::width]) for i in range(width)]
            info['max'] = [max(data[i::width]) for i in range(width)]
        self.accessors.append(info)
        return len(self.accessors)-1

    def write(self, path):
        assert max(len(vertices) for group in parts.values() for vertices, _, _ in group.values()) < 65536
        for part, group in parts.items():
            primitives = []
            for material, (vertices, normals, indices) in group.items():
                position = self.accessor([v for vertex in vertices for v in vertex], 'f', 3, 'VEC3', 34962, True)
                normal = self.accessor([v for vertex in normals for v in vertex], 'f', 3, 'VEC3', 34962)
                index = self.accessor(indices, 'H', 1, 'SCALAR', 34963)
                primitives.append({'attributes': {'POSITION': position, 'NORMAL': normal},
                                   'indices': index, 'material': material_ids[material]})
            self.meshes.append({'name': part, 'primitives': primitives})

        times = self.accessor([0, .0625, .125, .1875, .25], 'f', 1, 'SCALAR', bounds=True)
        rotations = [value for i in range(5) for value in (0, 0, sin(i*pi/4), cos(i*pi/4))]
        animation = self.accessor(rotations, 'f', 4, 'VEC4')
        gltf = {
            'asset': {'version': '2.0', 'generator': 'Vestta banner aircraft model'},
            'scene': 0, 'scenes': [{'name': 'Vestta high-wing trainer', 'nodes': [0]}],
            'nodes': [
                {'name': 'Vestta high-wing trainer', 'children': [1, 2]},
                {'name': 'Airframe', 'mesh': 0},
                {'name': 'Propeller', 'translation': [0, .08, 3.21], 'mesh': 1},
            ],
            'animations': [{'name': 'Propeller spin', 'samplers': [
                {'input': times, 'output': animation, 'interpolation': 'LINEAR'},
            ], 'channels': [{'sampler': 0, 'target': {'node': 2, 'path': 'rotation'}}]}],
            'extensionsUsed': ['KHR_materials_clearcoat'], 'meshes': self.meshes, 'materials': materials,
            'buffers': [{'byteLength': len(self.binary)}], 'bufferViews': self.views, 'accessors': self.accessors,
        }
        payload = json.dumps(gltf, separators=(',', ':')).encode()
        payload += b' ' * (-len(payload) % 4)
        self.binary.extend(b'\0' * (-len(self.binary) % 4))
        total = 12 + 8 + len(payload) + 8 + len(self.binary)
        with path.open('wb') as result:
            result.write(struct.pack('<4sII', b'glTF', 2, total))
            result.write(struct.pack('<I4s', len(payload), b'JSON'))
            result.write(payload)
            result.write(struct.pack('<I4s', len(self.binary), b'BIN\0'))
            result.write(self.binary)
        triangles = sum(len(indices)//3 for group in parts.values() for _, _, indices in group.values())
        print(f'{path.name} | {total:,} bytes | {triangles:,} triangles | {sum(len(p) for p in parts.values())} primitives')


if __name__ == '__main__':
    path = Path(__file__).resolve().parents[1] / 'public/assets/flight/vestta-banner-high-wing.glb'
    Glb().write(path)
