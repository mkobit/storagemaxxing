# Files for Stitch

These files are in the Stitch project of bead `sm-l9t3`, so that each design starts from the same objects.
The [domain model](../domain-model.md) and the [feature map](../feature-map.md) are the source of truth. If they change, change these files in the same pull request.

| File                                 | Path in Stitch         | Purpose                                                                       |
| ------------------------------------ | ---------------------- | ----------------------------------------------------------------------------- |
| [`objects.md`](objects.md)           | `docs/objects.md`      | The guide. Attach it to each prompt with `contextPaths`                       |
| [`object-map.html`](object-map.html) | `docs/object-map.html` | The picture of the objects, in the style of object-oriented UX, for the owner |

Stitch does not read this repository. After a merge that changes a file, send it again with `file_save`.
Do not edit the copies in Stitch. Another change on the canvas can be from the owner, so read it before you replace a file.

The map uses the colors of the [OOUX object mapping guide](https://assets-global.website-files.com/5e976d0bda4ef475db93479d/61032526fbdec614c635030e_Object%20Mapping%20Quick%20Start%20Guide.pdf): green for actions, blue for objects, yellow for content, and pink for data.
