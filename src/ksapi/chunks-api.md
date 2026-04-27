POST
/v1/chunks/search
Search Chunks Handler

Search over chunks using dense vector similarity or BM25 full-text.
Combines vector/keyword search with path-based authorization and optional metadata filters. Uses Qdrant for search and hydrates results from Postgres.

Parameters
Try it out
Name	Description
authorization
string | (string | null)
(header)
authorization
ks\_uat
string | (string | null)
(cookie)
ks\_uat
Request body

application/json
Example Value
Schema
{
"query": "string",
"search\_type": "dense\_only",
"parent\_path\_ids": \[
"3fa85f64-5717-4562-b3fc-2c963f66afa6"
],
"tag\_ids": \[
"3fa85f64-5717-4562-b3fc-2c963f66afa6"
],
"chunk\_types": \[
"TEXT"
],
"ingestion\_time\_after": "2026-03-13T06:53:36.824Z",
"active\_version\_only": true,
"top\_k": 5,
"score\_threshold": 0.3,
"with\_document": false
}
Responses
Code	Description	Links
200
Successful Response

Media type

application/json
Controls Accept header.
Example Value
Schema
\[
{
"id": "3fa85f64-5717-4562-b3fc-2c963f66afa6",
"path\_part\_id": "3fa85f64-5717-4562-b3fc-2c963f66afa6",
"content\_id": "3fa85f64-5717-4562-b3fc-2c963f66afa6",
"content": "string",
"chunk\_type": "TEXT",
"chunk\_metadata": {
"polygons": \[
{
"page": 0,
"polygon": {
"x": 0,
"y": 0,
"width": 0,
"height": 0
}
}
],
"s3\_urls": \[
"string"
],
"summary": "string",
"ingestion\_mode": "document",
"extracted\_text\_s3\_uri": "string",
"secondary\_taxonomy": "picture",
"sheet\_name": "string",
"block\_type": "string",
"source\_uri": "string",
"enriched\_html": "string",
"cell\_range": "string",
"dependency\_summary": {
"additionalProp1": {}
},
"formulas": \[
{
"additionalProp1": "string",
"additionalProp2": "string",
"additionalProp3": "string"
}
],
"key\_cells": \[
{
"additionalProp1": {}
}
],
"named\_ranges": \[
{
"additionalProp1": {}
}
]
},
"parent\_path\_id": "3fa85f64-5717-4562-b3fc-2c963f66afa6",
"prev\_sibling\_path\_id": "3fa85f64-5717-4562-b3fc-2c963f66afa6",
"next\_sibling\_path\_id": "3fa85f64-5717-4562-b3fc-2c963f66afa6",
"materialized\_path": "string",
"system\_managed": true,
"tenant\_id": "3fa85f64-5717-4562-b3fc-2c963f66afa6",
"created\_at": "2026-03-13T06:53:36.848Z",
"updated\_at": "2026-03-13T06:53:36.848Z",
"asset\_s3\_urls": \[
"string"
],
"document": {
"id": "3fa85f64-5717-4562-b3fc-2c963f66afa6",
"name": "string",
"document\_type": "PDF",
"document\_origin": "SOURCE"
},
"document\_version": {
"id": "3fa85f64-5717-4562-b3fc-2c963f66afa6",
"version": 0,
"name": "string"
},
"score": 0
}
]
No links
422
Validation Error

Media type

application/json
Example Value
Schema
{
"detail": \[
{
"loc": \[
"string",
0
],
"msg": "string",
"type": "string",
"input": "string",
"ctx": {}
}
]
}

<br />

GET
/v1/chunks/bulk
Get Chunks Bulk Handler

Batch-fetch chunks with their full ancestor path part IDs.

Returns standard chunk data plus path\_part\_id\_segments (the ordered ancestor chain from root to chunk) for each requested chunk. Non-existent IDs are silently skipped. Limited to 200 IDs per call.

Parameters
Try it out
Name Description
chunk\_ids
array<string> | (array<string> | null)
(query)
Chunk IDs to resolve (max 200)
authorization
string | (string | null)
(header)

ks\_uat
string | (string | null)
(cookie)

Responses
Code Description Links
200
Successful Response
Media type

Controls Accept header.
Example Value
Schema
\[
{
"id": "3fa85f64-5717-4562-b3fc-2c963f66afa6",
"path\_part\_id": "3fa85f64-5717-4562-b3fc-2c963f66afa6",
"content\_id": "3fa85f64-5717-4562-b3fc-2c963f66afa6",
"content": "string",
"chunk\_type": "TEXT",
"chunk\_metadata": {
"polygons": \[
{
"page": 0,
"polygon": {
"x": 0,
"y": 0,
"width": 0,
"height": 0
}
}
],
"s3\_urls": \[
"string"
],
"summary": "string",
"extracted\_text\_s3\_uri": "string",
"secondary\_taxonomy": "picture",
"sheet\_name": "string",
"block\_type": "string",
"source\_uri": "string",
"enriched\_html": "string",
"cell\_range": "string",
"dependency\_summary": {
"additionalProp1": {}
},
"formulas": \[
{
"additionalProp1": "string",
"additionalProp2": "string",
"additionalProp3": "string"
}
],
"key\_cells": \[
{
"additionalProp1": {}
}
],
"named\_ranges": \[
{
"additionalProp1": {}
}
]
},
"num\_tokens": 0,
"parent\_path\_id": "3fa85f64-5717-4562-b3fc-2c963f66afa6",
"prev\_sibling\_path\_id": "3fa85f64-5717-4562-b3fc-2c963f66afa6",
"next\_sibling\_path\_id": "3fa85f64-5717-4562-b3fc-2c963f66afa6",
"materialized\_path": "string",
"system\_managed": true,
"tenant\_id": "3fa85f64-5717-4562-b3fc-2c963f66afa6",
"created\_at": "2026-03-23T02:29:37.225Z",
"updated\_at": "2026-03-23T02:29:37.225Z",
"asset\_s3\_urls": \[
"string"
],
"document": {
"id": "3fa85f64-5717-4562-b3fc-2c963f66afa6",
"name": "string",
"document\_type": "PDF",
"document\_origin": "SOURCE"
},
"document\_version": {
"id": "3fa85f64-5717-4562-b3fc-2c963f66afa6",
"version": 0,
"name": "string"
},
"path\_part\_id\_segments": \[
"3fa85f64-5717-4562-b3fc-2c963f66afa6"
]
}
]
No links
422
Validation Error
Media type

Example Value
Schema
{
"detail": \[
{
"loc": \[
"string",
0
],
"msg": "string",
"type": "string",
"input": "string",
"ctx": {}
}
]
}
No links

GET
/v1/chunks/{chunk\_id}
Get Chunk Handler

Get a chunk by its ID, including content.

Parameters
Try it out
Name	Description
chunk\_id \*
string($uuid)
(path)
chunk\_id
with\_document
boolean
(query)
Include ancestor document\_id and document\_version\_id (default: false)

Default value : false

false
authorization
string | (string | null)
(header)
authorization
ks\_uat
string | (string | null)
(cookie)
ks\_uat
Responses
Code	Description	Links
200
Successful Response

Media type

application/json
Controls Accept header.
Example Value
Schema
{
"id": "3fa85f64-5717-4562-b3fc-2c963f66afa6",
"path\_part\_id": "3fa85f64-5717-4562-b3fc-2c963f66afa6",
"content\_id": "3fa85f64-5717-4562-b3fc-2c963f66afa6",
"content": "string",
"chunk\_type": "TEXT",
"chunk\_metadata": {
"polygons": \[
{
"page": 0,
"polygon": {
"x": 0,
"y": 0,
"width": 0,
"height": 0
}
}
],
"s3\_urls": \[
"string"
],
"summary": "string",
"ingestion\_mode": "document",
"extracted\_text\_s3\_uri": "string",
"secondary\_taxonomy": "picture",
"sheet\_name": "string",
"block\_type": "string",
"source\_uri": "string",
"enriched\_html": "string",
"cell\_range": "string",
"dependency\_summary": {
"additionalProp1": {}
},
"formulas": \[
{
"additionalProp1": "string",
"additionalProp2": "string",
"additionalProp3": "string"
}
],
"key\_cells": \[
{
"additionalProp1": {}
}
],
"named\_ranges": \[
{
"additionalProp1": {}
}
]
},
"parent\_path\_id": "3fa85f64-5717-4562-b3fc-2c963f66afa6",
"prev\_sibling\_path\_id": "3fa85f64-5717-4562-b3fc-2c963f66afa6",
"next\_sibling\_path\_id": "3fa85f64-5717-4562-b3fc-2c963f66afa6",
"materialized\_path": "string",
"system\_managed": true,
"tenant\_id": "3fa85f64-5717-4562-b3fc-2c963f66afa6",
"created\_at": "2026-03-13T06:55:04.308Z",
"updated\_at": "2026-03-13T06:55:04.308Z",
"asset\_s3\_urls": \[
"string"
],
"document": {
"id": "3fa85f64-5717-4562-b3fc-2c963f66afa6",
"name": "string",
"document\_type": "PDF",
"document\_origin": "SOURCE"
},
"document\_version": {
"id": "3fa85f64-5717-4562-b3fc-2c963f66afa6",
"version": 0,
"name": "string"
}
}
No links
422
Validation Error

Media type

application/json
Example Value
Schema
{
"detail": \[
{
"loc": \[
"string",
0
],
"msg": "string",
"type": "string",
"input": "string",
"ctx": {}
}
]
}

GET
/v1/chunks/version-chunk-ids
Get Version Chunk Ids Handler

Get all chunk IDs belonging to a document version.

Used by the embedding pipeline to discover chunks for a version.

Parameters
Try it out
Name	Description
document\_version\_id \*
string($uuid)
(query)
Document version ID

document\_version\_id
authorization
string | (string | null)
(header)
authorization
ks\_uat
string | (string | null)
(cookie)
ks\_uat
Responses
Code	Description	Links
200
Successful Response

Media type

application/json
Controls Accept header.
Example Value
Schema
{
"chunk\_ids": \[
"3fa85f64-5717-4562-b3fc-2c963f66afa6"
]
}
No links
422
Validation Error

Media type

application/json
Example Value
Schema
{
"detail": \[
{
"loc": \[
"string",
0
],
"msg": "string",
"type": "string",
"input": "string",
"ctx": {}
}
]
}


/v1/chunks/version-chunk-ids
Get all chunk IDs belonging to a document version.

Used by the embedding pipeline to discover chunks for a version.

Parameters
Try it out
Name	Description
document_version_id *
string($uuid)
(query)
Document version ID

authorization
string | (string | null)
(header)

ks_uat
string | (string | null)
(cookie)

Responses
Code	Description	Links
200	
Successful Response
Media type

Controls Accept header.
Example Value
Schema
{
  "chunk_ids": [
    "3fa85f64-5717-4562-b3fc-2c963f66afa6"
  ]
}
No links
422	
Validation Error
Media type

Example Value
Schema
{
  "detail": [
    {
      "loc": [
        "string",
        0
      ],
      "msg": "string",
      "type": "string",
      "input": "string",
      "ctx": {}
    }
  ]
}

/v1/chunks/{chunk_id}/neighbors
Get neighboring siblings by traversing the sibling linked list.

Walks the sibling chain backward (prev) and forward (next) from the anchor chunk. Returns sections and chunks in sibling order within the same parent.

When chunks_only=true, the traversal stops at the first non-CHUNK sibling in each direction, returning only chunk neighbors.

Parameters
Try it out
Name	Description
chunk_id *
string($uuid)
(path)

prev
integer
(query)
Number of preceding siblings to include
Default value : 1


maximum: 20
minimum: 0
next
integer
(query)
Number of succeeding siblings to include
Default value : 1


maximum: 20
minimum: 0
chunks_only
boolean
(query)
When true, stop traversal at non-CHUNK siblings (default: false)
Default value : false


authorization
string | (string | null)
(header)

ks_uat
string | (string | null)
(cookie)

Responses
Code	Description	Links
200	
Successful Response
Media type

Controls Accept header.
Example Value
Schema
{
  "items": [
    {
      "part_type": "SECTION",
      "path_part_id": "3fa85f64-5717-4562-b3fc-2c963f66afa6",
      "name": "string",
      "parent_path_id": "3fa85f64-5717-4562-b3fc-2c963f66afa6",
      "metadata_obj_id": "3fa85f64-5717-4562-b3fc-2c963f66afa6",
      "depth": 0,
      "page_number": 0,
      "materialized_path": "string",
      "system_managed": true,
      "created_at": "2026-03-23T02:33:13.340Z",
      "updated_at": "2026-03-23T02:33:13.340Z"
    },
    {
      "part_type": "CHUNK",
      "path_part_id": "3fa85f64-5717-4562-b3fc-2c963f66afa6",
      "name": "string",
      "parent_path_id": "3fa85f64-5717-4562-b3fc-2c963f66afa6",
      "metadata_obj_id": "3fa85f64-5717-4562-b3fc-2c963f66afa6",
      "depth": 0,
      "content": "string",
      "chunk_type": "TEXT",
      "chunk_metadata": {
        "polygons": [
          {
            "page": 0,
            "polygon": {
              "x": 0,
              "y": 0,
              "width": 0,
              "height": 0
            }
          }
        ],
        "s3_urls": [
          "string"
        ],
        "summary": "string",
        "extracted_text_s3_uri": "string",
        "secondary_taxonomy": "picture",
        "sheet_name": "string",
        "block_type": "string",
        "source_uri": "string",
        "enriched_html": "string",
        "cell_range": "string",
        "dependency_summary": {
          "additionalProp1": {}
        },
        "formulas": [
          {
            "additionalProp1": "string",
            "additionalProp2": "string",
            "additionalProp3": "string"
          }
        ],
        "key_cells": [
          {
            "additionalProp1": {}
          }
        ],
        "named_ranges": [
          {
            "additionalProp1": {}
          }
        ]
      },
      "materialized_path": "string",
      "system_managed": true,
      "created_at": "2026-03-23T02:33:13.340Z",
      "updated_at": "2026-03-23T02:33:13.340Z"
    }
  ],
  "anchor_index": 0
}
No links
422	
Validation Error
Media type

Example Value
Schema
{
  "detail": [
    {
      "loc": [
        "string",
        0
      ],
      "msg": "string",
      "type": "string",
      "input": "string",
      "ctx": {}
    }
  ]
}
No links