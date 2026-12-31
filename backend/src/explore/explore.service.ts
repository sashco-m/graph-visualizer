import { Injectable, NotFoundException } from '@nestjs/common';
import { Actor, Movie } from 'src/graph/graph.dto';
import { GraphService } from 'src/graph/graph.service';

export interface ExpandedNode {
  id: string;
  label: string;
  birthYear: string;
  movies: string[];
}

const toNode = (actor: Actor) => ({
  id: actor.id,
  label: actor.name,
  birthYear: actor.birthYear,
});

@Injectable()
export class ExploreService {
  constructor(private readonly graphService: GraphService) {}

  async expandNode(nconst: string) {
    const [person] = await this.graphService.runCypher<{ result: Actor }>(
      `MATCH (p:Person {id: $id}) RETURN p`,
      { id: nconst },
    );
    if (!person) throw new NotFoundException(`No person with id ${nconst}`);
    const root = person.result;

    const rows = await this.graphService.runCypher<{ a2: Actor; m: Movie }>(
      `
        MATCH (a1:Person {id: $id})-[:ACTED_IN]->(m:Movie)<-[:ACTED_IN]-(a2:Person)
        WHERE a1.id <> a2.id
        RETURN DISTINCT a2, m
        `,
      {
        id: nconst,
      },
      ['a2', 'm'],
    );

    // Each movie is sent once and nodes refer to it by id. The client builds
    // the edges, since every new node shares its `movies` with the root.
    const movies: Record<string, { title: string; year: number }> = {};
    const newNodes = new Map<string, ExpandedNode>();

    for (const { a2, m } of rows) {
      movies[m.id] = { title: m.title, year: m.year };

      const node = newNodes.get(a2.id);
      if (node) {
        node.movies.push(m.id);
      } else {
        newNodes.set(a2.id, { ...toNode(a2), movies: [m.id] });
      }
    }

    return {
      rootNode: { ...toNode(root), movies: Object.keys(movies) },
      newNodes: Array.from(newNodes.values()),
      movies,
    };
  }

  async searchNodes(query: string) {
    const rows = await this.graphService.runCypher<{
      id: string;
      name: string;
      birthYear: number;
    }>(
      `
            MATCH (p:Person)
            WHERE toLower(p.name) CONTAINS toLower($query)
            RETURN p
            // names starting with the query first, then any word in the name
            ORDER BY CASE
                WHEN toLower(p.name) STARTS WITH toLower($query) THEN 0
                WHEN toLower(p.name) CONTAINS (' ' + toLower($query)) THEN 1
                ELSE 2
            END, p.id
            LIMIT 10
        `,
      {
        query,
      },
    );

    return rows;
  }
}
