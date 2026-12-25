const TEST_IMAGE = /data:image\/(?:avif|webp);base64,[^'"]+/g;

/**
 * Leaves out of the build what a strict host may refuse. three.js's model loader carries two tiny pictures
 * for testing image formats; these models hold no pictures, so nothing misses them.
 */
export function plainBuild() {
  return {
    name: 'plain-build',
    apply: 'build',
    transform(code, id) {
      if (id.includes('GLTFLoader')) {
        return { code: code.replace(TEST_IMAGE, ''), map: null };
      }
    },
    transformIndexHtml: {
      order: 'post',
      // Everything comes from the page's own folder, so cross-origin rules only get in the way
      handler: (html) => html.replaceAll(' crossorigin', ''),
    },
  };
}
