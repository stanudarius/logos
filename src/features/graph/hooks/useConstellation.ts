import { useEffect, useSyncExternalStore } from "react";
import { supabase } from "@/src/lib/supabase";
import type {
  Node,
  GraphEdge,
  EdgeRelationship,
} from "@/src/features/graph/types";

interface ConstellationData {
  nodes: Node[];
  edges: GraphEdge[];
}

async function fetchConstellationData(): Promise<ConstellationData> {
  const [nodesResponse, edgesResponse] = await Promise.all([
    supabase.from("constellation_nodes").select("*"),
    supabase.from("constellation_edges").select("*"),
  ]);

  if (nodesResponse.error) throw nodesResponse.error;
  if (edgesResponse.error) throw edgesResponse.error;

  const fetchedNodes: Node[] = (nodesResponse.data || []).map((n) => ({
    id: n.id,
    label: n.label,
    x: Number(n.pos_x),
    y: Number(n.pos_y),
    group: n.group_name as Node["group"],
  }));

  const fetchedEdges: GraphEdge[] = (edgesResponse.data || []).map((e) => ({
    from: e.from_node,
    to: e.to_node,
    relationship: e.relationship as EdgeRelationship,
    dashed: e.dashed,
  }));

  return { nodes: fetchedNodes, edges: fetchedEdges };
}

type GraphSnapshot = ConstellationData & {
  status: "idle" | "loading" | "ready" | "error";
  error: Error | null;
};

let snapshot: GraphSnapshot = {
  nodes: [],
  edges: [],
  status: "idle",
  error: null,
};
const listeners = new Set<() => void>();

function publish(next: GraphSnapshot) {
  snapshot = next;
  listeners.forEach((notify) => notify());
}

function subscribe(notify: () => void) {
  listeners.add(notify);
  return () => {
    listeners.delete(notify);
  };
}

async function loadGraph() {
  if (snapshot.status === "loading" || snapshot.status === "ready") return;
  publish({ ...snapshot, status: "loading", error: null });
  try {
    const data = await fetchConstellationData();
    publish({ ...data, status: "ready", error: null });
  } catch (cause) {
    const error =
      cause instanceof Error
        ? cause
        : new Error("Could not load the constellation");
    publish({ ...snapshot, status: "error", error });
  }
}

const getSnapshot = () => snapshot;

export function useConstellation() {
  const graph = useSyncExternalStore(subscribe, getSnapshot);
  useEffect(() => {
    void loadGraph();
  }, []);
  return {
    nodes: graph.nodes,
    edges: graph.edges,
    error: graph.error,
    isLoading: graph.status === "idle" || graph.status === "loading",
    refetch: loadGraph,
  };
}
