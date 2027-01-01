"""Edit the embedded Olin and Curtis web details without the original film pipeline."""
import argparse
import gzip
import json
from pathlib import Path
import numpy as np

SOURCE = Path(__file__).with_name('flight.bin.gz')
TRACK_BYTES = 14300 * 5 * 4


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    action = parser.add_mutually_exclusive_group(required=True)
    action.add_argument('--unpack', type=Path, help='Write the three editable meshes to a new JSON file.')
    action.add_argument('--pack', type=Path, help='Replace the meshes while retaining the supplied camera and cues.')
    parser.add_argument('--output', type=Path, default=SOURCE)
    args = parser.parse_args()
    data = gzip.decompress(SOURCE.read_bytes())
    track = data[:TRACK_BYTES]
    metadata = json.loads(data[TRACK_BYTES:])
    assert (metadata['count'], metadata['fps'], metadata['lens']) == (14300, 24, 21)
    assert np.isfinite(np.frombuffer(track, '<f4')).all()
    if args.unpack:
        with args.unpack.open('x', encoding='utf8') as file:
            json.dump(metadata['geometry'], file)
        return
    models = json.loads(args.pack.read_bytes())
    assert models.keys() == metadata['geometry'].keys()
    for name, mesh in models.items():
        vertices = np.asarray(mesh['positions'], dtype=float)
        faces = np.asarray(mesh['triangles'])
        colors = np.asarray(mesh['colors'], dtype=float)
        transforms = np.asarray(mesh['instances'], dtype=float)
        assert vertices.ndim == 2 and vertices.shape[1] == 3, name
        assert faces.ndim == 2 and faces.shape[1] == 3 and faces.dtype.kind in 'iu', name
        assert faces.min() >= 0 and faces.max() < len(vertices), name
        assert colors.shape == faces.shape, name
        assert transforms.shape == (len(metadata['geometry'][name]['instances']), 4, 4), name
        assert all(np.isfinite(a).all() for a in (vertices, colors, transforms)), name
    metadata['geometry'] = models
    payload = track + json.dumps(metadata, separators=(',', ':'), allow_nan=False).encode()
    packed = gzip.compress(payload, compresslevel=7, mtime=0)
    assert gzip.decompress(packed) == payload
    args.output.write_bytes(packed)


if __name__ == '__main__':
    main()
