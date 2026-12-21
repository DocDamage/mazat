#pragma once
#include "CoreMinimal.h"
#include "Components/ActorComponent.h"
#include "Components/PrimitiveComponent.h"
#include "MazatStructureBridge.generated.h"

USTRUCT(BlueprintType)
struct FMazatCommittedState
{
    GENERATED_BODY()
    UPROPERTY(EditAnywhere, BlueprintReadWrite, Category="Mazat")
    FName Id;
    UPROPERTY(EditAnywhere, BlueprintReadWrite, Category="Mazat")
    float NormalizedHealth = 1.0f;
};

// Add to the host game module and bind imported components by stable IDs.
UCLASS(ClassGroup=(Mazat), meta=(BlueprintSpawnableComponent))
class UMazatStructureBridge : public UActorComponent
{
    GENERATED_BODY()
public:
    UPROPERTY(EditAnywhere, BlueprintReadWrite, Category="Mazat")
    TMap<FName, TObjectPtr<UPrimitiveComponent>> Pieces;

    UFUNCTION(BlueprintCallable, Category="Mazat")
    bool ApplyCommittedState(FName Id, float NormalizedHealth);

    UFUNCTION(BlueprintCallable, Category="Mazat")
    bool ApplyCommittedBatch(const TArray<FMazatCommittedState>& States);
private:
    TMap<TWeakObjectPtr<UPrimitiveComponent>, ECollisionEnabled::Type> OriginalCollision;

};
