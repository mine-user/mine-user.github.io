function getViewAnimationLayerInfo(pseudoElement) {
    const match = pseudoElement.match(
    // `group-children` (nested transitions) before `group` so it wins.
    // Anchor at the start and exclude `)` from the layer name to avoid backtracking.
    /^::view-transition-(group-children|image-pair|old|new|group)\(([^)]*)\)/);
    if (!match)
        return null;
    return { layer: match[2], type: match[1] };
}

export { getViewAnimationLayerInfo };
//# sourceMappingURL=get-layer-info.mjs.map
