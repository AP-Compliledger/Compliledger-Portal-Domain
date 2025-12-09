# POA&M Filtering by Artifact ID - Backend Requirements

## Issue Summary

The frontend is attempting to filter POA&M (Plan of Action & Milestones) items by `artifact_id`, but the backend API endpoint `/api/oscal/poam` does not appear to support filtering by this parameter. As a result, **all POA&M items across all artifacts are being returned**, instead of only the POA&M items associated with the currently viewed artifact.

---

## Current Frontend Implementation

### 1. API Call (Frontend)

**File:** `src/lib/api.ts` (lines 462-468)

```typescript
listPoam: (params?: { page?: number; limit?: number; artifact_id?: string }) => {
  const q = new URLSearchParams();
  if (params?.page != null) q.set('page', String(params.page));
  if (params?.limit != null) q.set('limit', String(params.limit));
  if (params?.artifact_id) q.set('artifact_id', params.artifact_id);
  const qs = q.toString();
  return reqOscal<OscalPoamListResponse>(`/api/oscal/poam${qs ? `?${qs}` : ''}`);
},
```

**Request being made:**
```
GET /api/oscal/poam?artifact_id=<artifact_uuid>
```

### 2. Frontend Usage

**File:** `src/components/oscal/OscalAssessmentPanel.tsx` (lines 338-352)

```typescript
const loadPoamList = async () => {
  try {
    // Filter POA&M items by the current artifact ID
    const currentArtifactId = actualSarArtifactId || sarArtifactId || artifactId;
    const response = await oscalApi.listPoam({ artifact_id: currentArtifactId });

    // Additional client-side filter as fallback if API doesn't support artifact_id filter
    const filteredItems = (response.items || []).filter(item =>
      !item.artifact_id || item.artifact_id === currentArtifactId
    );

    setPoamList(filteredItems);
  } catch (error) {
    console.error('Failed to load POA&M list:', error);
  }
};
```

---

## Problem Analysis

### Root Cause

The backend API endpoint `GET /api/oscal/poam` is **ignoring the `artifact_id` query parameter** and returning all POA&M items regardless of which artifact they belong to.

### Why Client-Side Filtering Doesn't Work

The frontend has a fallback client-side filter, but it fails because:

1. **The `OscalPoamListItem` response does not include `artifact_id`** in the list response
2. The filter condition `!item.artifact_id || item.artifact_id === currentArtifactId` always passes when `artifact_id` is undefined/null

### Current Response Structure (Observed)

```json
{
  "total": 10,
  "page": 1,
  "limit": 20,
  "items": [
    {
      "id": "poam-uuid-1",
      "title": "Remediate AC-1: ...",
      "severity": "high",
      "status": "open",
      "completion_percentage": 0,
      "due_date": null,
      "created_at": "2024-12-07T..."
      // NOTE: artifact_id is MISSING from list response
    }
  ]
}
```

---

## Required Backend Changes

### Option A: Server-Side Filtering (Recommended)

Modify the `GET /api/oscal/poam` endpoint to accept and filter by `artifact_id`:

**Request:**
```
GET /api/oscal/poam?artifact_id=<uuid>
```

**Expected Behavior:**
- When `artifact_id` is provided, return only POA&M items where `artifact_id` matches
- When `artifact_id` is not provided, return all POA&M items (current behavior)

**SQL Example:**
```sql
-- When artifact_id filter is provided
SELECT * FROM poam_items
WHERE artifact_id = $1
ORDER BY created_at DESC
LIMIT $2 OFFSET $3;

-- When no filter
SELECT * FROM poam_items
ORDER BY created_at DESC
LIMIT $1 OFFSET $2;
```

### Option B: Include `artifact_id` in List Response

If server-side filtering is not immediately feasible, at minimum include `artifact_id` in the list response so client-side filtering can work:

**Updated Response Structure:**
```json
{
  "total": 10,
  "page": 1,
  "limit": 20,
  "items": [
    {
      "id": "poam-uuid-1",
      "title": "Remediate AC-1: ...",
      "severity": "high",
      "status": "open",
      "completion_percentage": 0,
      "due_date": null,
      "created_at": "2024-12-07T...",
      "artifact_id": "artifact-uuid-123",  // <-- ADD THIS
      "finding_id": "finding-uuid-456"     // <-- ADD THIS (optional but useful)
    }
  ]
}
```

---

## Expected Interface (Frontend TypeScript)

The frontend expects the following structure:

```typescript
interface OscalPoamListItem {
  id: string;
  title: string;
  severity: 'high' | 'medium' | 'low';
  status: 'open' | 'in_progress' | 'closed';
  completion_percentage: number;
  due_date: string | null;
  created_at: string;
  artifact_id?: string;   // Should be included for filtering
  finding_id?: string;    // Should be included for reference
}

interface OscalPoamListResponse {
  total: number;
  page: number;
  limit: number;
  items: OscalPoamListItem[];
}
```

---

## API Contract Summary

### Endpoint
```
GET /api/oscal/poam
```

### Query Parameters

| Parameter     | Type   | Required | Description                                      |
|---------------|--------|----------|--------------------------------------------------|
| `page`        | number | No       | Page number for pagination (default: 1)          |
| `limit`       | number | No       | Items per page (default: 20)                     |
| `artifact_id` | string | No       | **NEW** - Filter POA&M items by artifact UUID    |

### Response

```json
{
  "total": 5,
  "page": 1,
  "limit": 20,
  "items": [
    {
      "id": "uuid",
      "title": "string",
      "severity": "high|medium|low",
      "status": "open|in_progress|closed",
      "completion_percentage": 0-100,
      "due_date": "ISO date string or null",
      "created_at": "ISO date string",
      "artifact_id": "uuid",    // REQUIRED for filtering
      "finding_id": "uuid"      // OPTIONAL but recommended
    }
  ]
}
```

---

## Testing

After implementing the fix, verify with:

```bash
# Should return only POA&M items for specific artifact
curl "https://api.example.com/api/oscal/poam?artifact_id=<artifact-uuid>"

# Should return all POA&M items
curl "https://api.example.com/api/oscal/poam"
```

---

## Priority

**HIGH** - This is a data isolation issue. Users are currently seeing POA&M items from other artifacts/assessments, which could be confusing and potentially a data privacy concern in multi-tenant scenarios.

---

## Contact

Frontend implementation is ready and waiting for this backend change. Once implemented, the filtering will work automatically without any additional frontend changes.
