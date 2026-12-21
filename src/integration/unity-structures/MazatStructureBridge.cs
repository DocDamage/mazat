using System;
using System.Collections.Generic;
using UnityEngine;
using System.Threading;

// Import GLB with the project's existing importer; attach this to the resulting root.
// Stable IDs are assigned in the inspector. This is an event bridge, not a fracture solver.
public sealed class MazatStructureBridge : MonoBehaviour
{
    [Serializable] public sealed class Piece {
        public string id;
        public GameObject root;
        public Renderer renderer;
    }
    [Serializable] public struct CommittedState { public string id; public float normalizedHealth; }
    [SerializeField] private Piece[] pieces = Array.Empty<Piece>();
    private readonly Dictionary<string, Piece> index = new Dictionary<string, Piece>();
    private readonly MaterialPropertyBlock props = new MaterialPropertyBlock();
    private int gameThread;
    private void Awake() {
        gameThread = Thread.CurrentThread.ManagedThreadId;
        foreach (var p in pieces) {
            if (p == null || String.IsNullOrEmpty(p.id) || p.root == null || index.ContainsKey(p.id)) {
                enabled = false; Debug.LogError("Invalid MAZAT piece mapping", this); return;
            }
            index.Add(p.id, p);
        }
    }
    // Validate every item before writing any visual/collision state. This is
    // the committed host event contract, not runtime mesh fracture in Unity.
    public bool ApplyCommittedBatch(CommittedState[] states) {
        if (Thread.CurrentThread.ManagedThreadId != gameThread || !enabled || states == null || states.Length > 256) return false;
        var seen = new HashSet<string>();
        foreach (var s in states) {
            if (String.IsNullOrEmpty(s.id) || !seen.Add(s.id) || !index.TryGetValue(s.id, out var p) || p.root == null
                || float.IsNaN(s.normalizedHealth) || float.IsInfinity(s.normalizedHealth)
                || s.normalizedHealth < 0 || s.normalizedHealth > 1) return false;
        }
        foreach (var s in states) if (!ApplyState(s.id, s.normalizedHealth)) return false;
        return true;
    }
    // Call on the game thread after the authoritative runtime commits a state.
    public bool ApplyState(string id, float normalizedHealth) {
        if (Thread.CurrentThread.ManagedThreadId != gameThread || !enabled || String.IsNullOrEmpty(id) || !index.TryGetValue(id, out var p) || p.root == null || float.IsNaN(normalizedHealth)
            || float.IsInfinity(normalizedHealth) || normalizedHealth < 0 || normalizedHealth > 1) return false;
        if (p.renderer != null) {
            p.renderer.GetPropertyBlock(props);
            props.SetFloat("_MazatDamage", 1f - normalizedHealth);
            p.renderer.SetPropertyBlock(props);
        }
        p.root.SetActive(normalizedHealth > 0);
        return true;
    }
}
