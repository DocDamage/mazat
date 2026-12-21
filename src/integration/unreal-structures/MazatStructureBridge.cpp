#include "MazatStructureBridge.h"

bool UMazatStructureBridge::ApplyCommittedState(FName Id, float NormalizedHealth)
{
    if (!IsInGameThread() || Id.IsNone() || !FMath::IsFinite(NormalizedHealth) ||
        NormalizedHealth < 0.0f || NormalizedHealth > 1.0f) return false;
    const TObjectPtr<UPrimitiveComponent>* Found = Pieces.Find(Id);
    if (!Found || !IsValid(Found->Get())) return false;
    UPrimitiveComponent* Piece = Found->Get();
    const TWeakObjectPtr<UPrimitiveComponent> Key(Piece);
    if (!OriginalCollision.Contains(Key)) OriginalCollision.Add(Key, Piece->GetCollisionEnabled());
    Piece->SetVisibility(NormalizedHealth > 0.0f, true);
    Piece->SetCollisionEnabled(NormalizedHealth > 0.0f
        ? OriginalCollision.FindChecked(Key) : ECollisionEnabled::NoCollision);
    Piece->SetCustomPrimitiveDataFloat(0, 1.0f - NormalizedHealth);
    return true;
}


bool UMazatStructureBridge::ApplyCommittedBatch(const TArray<FMazatCommittedState>& States)
{
    if (!IsInGameThread() || States.Num() > 256) return false;
    TSet<FName> Seen;
    for (const FMazatCommittedState& State : States)
    {
        const TObjectPtr<UPrimitiveComponent>* Found = Pieces.Find(State.Id);
        if (State.Id.IsNone() || Seen.Contains(State.Id) || !Found || !IsValid(Found->Get()) ||
            !FMath::IsFinite(State.NormalizedHealth) || State.NormalizedHealth < 0.0f || State.NormalizedHealth > 1.0f) return false;
        Seen.Add(State.Id);
    }
    for (const FMazatCommittedState& State : States)
        if (!ApplyCommittedState(State.Id, State.NormalizedHealth)) return false;
    return true;
}
